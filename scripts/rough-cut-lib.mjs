// 视频制作前初剪算法库（纯函数，供 rough-cut.mjs 与单元测试共用）
// 功能：结合口播文案、语音转写时间码与静音检测，自动识别并剪除长停顿、开头结尾废片、独立语气词、口误卡壳与重录片段，
// 生成可审核/可人工微调的 roughCut.json、初剪清单.md，并将字幕时间码精确重映射到初剪时间轴。
import {normalize, removeSilentCaptions} from './episode-lib.mjs';

export const ROUGH_CUT_DEFAULTS = {
  silenceDb: -42,
  silenceMin: 0.35,
  maxPause: 0.45,
  keepPad: 0.08,
  trimStartPad: 0.10,
  trimEndPad: 0.18,
  mergeGap: 0.16,
  retakeWindow: 14,
  audioFade: 0.012,
};

const FILLER_RE = /^(?:嗯+|呃+|额+|啊+|哦+|噢+|哎+|唉+|诶+|那个|这个|就是说?|然后呢?|怎么说呢?|对吧)+$/;
const NG_CUE_RE = /重来|再来一遍|再录一遍|重新录|说错了|念错了|卡壳了|刚才那句不算|算了重来|重录/;

export function parseSilenceIntervals(stderr, duration) {
  const intervals = [];
  let quietStart = null;
  for (const match of String(stderr || '').matchAll(/silence_(start|end):\s*([\d.]+)/g)) {
    if (match[1] === 'start') {
      quietStart = Number(match[2]);
    } else if (quietStart !== null) {
      const end = Number(match[2]);
      if (end > quietStart) intervals.push([quietStart, Math.min(duration, end)]);
      quietStart = null;
    }
  }
  if (quietStart !== null && duration > quietStart) intervals.push([quietStart, duration]);
  return intervals;
}

function commonPrefixLen(a, b) {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] === b[i]) i++;
  return i;
}

function charOverlapRatio(shorter, longer) {
  if (!shorter || !longer) return 0;
  const counts = new Map();
  for (const ch of longer) counts.set(ch, (counts.get(ch) || 0) + 1);
  let hits = 0;
  for (const ch of shorter) {
    const left = counts.get(ch) || 0;
    if (left > 0) {
      hits++;
      counts.set(ch, left - 1);
    }
  }
  return hits / shorter.length;
}

// 计算某句口播在标准文案中的最佳局部匹配度（0~1）
export function scriptMatchScore(text, scriptNorm) {
  const s = normalize(text);
  if (!s || !scriptNorm) return 0;
  if (scriptNorm.includes(s)) return 1;
  if (s.length <= 2) return scriptNorm.includes(s) ? 1 : 0;
  const win = Math.min(scriptNorm.length, Math.max(s.length + 4, Math.ceil(s.length * 1.4)));
  let best = 0;
  for (let i = 0; i <= Math.max(0, scriptNorm.length - win); i += Math.max(1, Math.floor(s.length / 3))) {
    const slice = scriptNorm.slice(i, i + win);
    const score = charOverlapRatio(s, slice);
    if (score > best) best = score;
    if (best >= 0.98) return best;
  }
  const tail = scriptNorm.slice(Math.max(0, scriptNorm.length - win));
  return Math.max(best, charOverlapRatio(s, tail));
}

function appearsRepeatedInScript(phrase, scriptNorm) {
  if (!phrase || !scriptNorm) return false;
  const first = scriptNorm.indexOf(phrase);
  if (first < 0) return false;
  return scriptNorm.indexOf(phrase, first + phrase.length) >= 0;
}

function classifySegments(segments, scriptNorm, options) {
  const retakeWindow = options.retakeWindow ?? ROUGH_CUT_DEFAULTS.retakeWindow;
  const decisions = segments.map((seg, index) => ({
    index,
    start: seg.start,
    end: seg.end,
    text: seg.text,
    norm: normalize(seg.text),
    action: 'keep',
    reason: null,
    note: '',
  }));

  for (let i = 0; i < decisions.length; i++) {
    const cur = decisions[i];
    if (!cur.norm) {
      cur.action = 'drop';
      cur.reason = 'empty';
      cur.note = '无有效语音文本';
      continue;
    }

    // 1. 明确重录 / NG 提示语
    if (NG_CUE_RE.test(cur.text) && (!scriptNorm || !scriptNorm.includes(cur.norm))) {
      cur.action = 'drop';
      cur.reason = 'ng';
      cur.note = '检测到明确重录/口误提示词';
      continue;
    }

    // 2. 独立语气词 / 犹豫填充词
    if (cur.norm.length <= 4 && FILLER_RE.test(cur.norm) && (!scriptNorm || !scriptNorm.includes(cur.norm))) {
      cur.action = 'drop';
      cur.reason = 'filler';
      cur.note = '独立语气停顿词（不在文案中）';
      continue;
    }

    // 3. 检测口误卡壳与重录（与后续 1~3 句比对）
    let retakeTarget = null;
    for (let j = i + 1; j < Math.min(decisions.length, i + 4); j++) {
      const next = decisions[j];
      if (!next.norm || next.start - cur.end > retakeWindow) break;
      const prefix = commonPrefixLen(cur.norm, next.norm);
      const overlap = charOverlapRatio(cur.norm, next.norm);
      const curScore = scriptNorm ? scriptMatchScore(cur.text, scriptNorm) : 0;
      const nextScore = scriptNorm ? scriptMatchScore(next.text, scriptNorm) : 0;

      // 若前后两句按顺序同时存在于参考文案中（例如中文常见的排比、顶真修辞“业主就不配合，业主越不配合”“外卖很多...外卖多不一定代表”），绝不误判为重录
      const curPosInScript = scriptNorm ? scriptNorm.indexOf(cur.norm) : -1;
      const bothOrderedInScript = curPosInScript >= 0 && (
        scriptNorm.indexOf(next.norm, curPosInScript + Math.max(1, cur.norm.length - 1)) >= 0
        || (next.norm.length >= 4 && scriptMatchScore(next.text, scriptNorm.slice(curPosInScript + cur.norm.length)) >= 0.72)
      );
      if (bothOrderedInScript) continue;

      // 情况 A：前句是后句的截断前缀（如“买房最容易”→“买房最容易踩的三个坑”）
      const isTruncatedStart = cur.norm.length >= 2 && next.norm.startsWith(cur.norm) && next.norm.length > cur.norm.length && !appearsRepeatedInScript(cur.norm, scriptNorm);
      // 情况 B：开头高度重合（≥3字）且后句更长或更贴合文案
      const isRestart = prefix >= 3 && (next.norm.length >= cur.norm.length || (scriptNorm && nextScore >= curScore)) && !appearsRepeatedInScript(cur.norm.slice(0, prefix), scriptNorm);
      // 情况 C：整句高重合重读（≥0.68），保留后面更完整/更贴合文案的一遍
      const isDuplicateTake = cur.norm.length >= 3 && overlap >= 0.68 && (next.norm.length >= cur.norm.length || (scriptNorm && nextScore >= curScore + 0.05)) && !appearsRepeatedInScript(cur.norm, scriptNorm);

      if (isTruncatedStart || isRestart || isDuplicateTake) {
        // 如果后句本身是明确 NG 提示语则不作为目标
        if (NG_CUE_RE.test(next.text)) continue;
        retakeTarget = {j, isTruncatedStart, isRestart, isDuplicateTake, nextText: next.text};
        break;
      }
    }
    if (retakeTarget) {
      cur.action = 'drop';
      cur.reason = 'retake';
      cur.note = retakeTarget.isTruncatedStart
        ? `句首卡壳截断，保留后续完整句「${retakeTarget.nextText}」`
        : `疑似口误/重录，保留后续更完整表达「${retakeTarget.nextText}」`;
      continue;
    }

    // 4. 对照参考文案检测明显偏离文案的短口误片段
    if (scriptNorm && scriptNorm.length >= 15 && cur.norm.length <= 6) {
      const score = scriptMatchScore(cur.text, scriptNorm);
      if (score < 0.34) {
        cur.action = 'drop';
        cur.reason = 'flub';
        cur.note = `与文案匹配度低（${Math.round(score * 100)}%），疑似口误或杂音`;
      }
    }
  }

  return decisions;
}

// 如果单条保留语句内部夹着一段超过 maxPause 的长停顿静音，将其拆开剪掉
function splitInternalLongSilences(span, silenceIntervals, maxPause, keepPad) {
  const internal = (silenceIntervals || [])
    .map(([a, b]) => [Math.max(a, span.start), Math.min(b, span.end)])
    .filter(([a, b]) => b - a >= maxPause && a > span.start + keepPad + 0.08 && b < span.end - keepPad - 0.08)
    .sort((x, y) => x[0] - y[0]);
  if (!internal.length) return [span];

  const out = [];
  let cursor = span.start;
  for (const [sa, sb] of internal) {
    const leftEnd = Math.min(sb, sa + keepPad);
    if (leftEnd > cursor + 0.06) out.push({...span, start: cursor, end: leftEnd});
    cursor = Math.max(sa, sb - keepPad);
  }
  if (span.end > cursor + 0.06) out.push({...span, start: cursor, end: span.end});
  return out.length ? out : [span];
}

export function planRoughCut({segments = [], silenceIntervals = [], duration = 0, transcript = '', options = {}} = {}) {
  const cfg = {...ROUGH_CUT_DEFAULTS, ...options};
  const validDur = Math.max(duration, ...segments.map(s => s.end || 0), 0);
  const cleaned = removeSilentCaptions(
    segments
      .map(s => ({start: Math.max(0, Number(s.start) || 0), end: Math.min(validDur, Number(s.end) || 0), text: String(s.text || '').trim()}))
      .filter(s => s.end > s.start && s.text),
    silenceIntervals
  ).sort((a, b) => a.start - b.start);

  const scriptNorm = normalize(transcript);
  const decisions = classifySegments(cleaned, scriptNorm, cfg);
  const dropped = decisions.filter(d => d.action === 'drop');
  const keptDecisions = decisions.filter(d => d.action === 'keep');

  // 为每条保留句加上自然呼吸留白，并切分句内超长停顿
  const rawSpans = [];
  keptDecisions.forEach((d, idx) => {
    const padBefore = idx === 0 ? cfg.trimStartPad : cfg.keepPad;
    const padAfter = idx === keptDecisions.length - 1 ? cfg.trimEndPad : cfg.keepPad;
    // 防止留白侵占相邻被剪掉的口误/重录段
    const prevDropEnd = dropped.filter(x => x.end <= d.start + 0.02).reduce((m, x) => Math.max(m, x.end), 0);
    const nextDropStart = dropped.filter(x => x.start >= d.end - 0.02).reduce((m, x) => Math.min(m, x.start), validDur);
    const s = Math.max(0, prevDropEnd, d.start - padBefore);
    const e = Math.min(validDur, nextDropStart, d.end + padAfter);
    if (e <= s + 0.03) return;
    const split = splitInternalLongSilences({start: s, end: e, texts: [d.text]}, silenceIntervals, cfg.maxPause, cfg.keepPad);
    rawSpans.push(...split);
  });

  // 合并间距 <= mergeGap 且中间不含被剪口误段的连续区间，避免碎切
  const merged = [];
  for (const sp of rawSpans.sort((a, b) => a.start - b.start)) {
    const prev = merged.at(-1);
    const hasDropBetween = prev && dropped.some(d => d.start >= prev.end - 0.02 && d.end <= sp.start + 0.02);
    const longSilenceBetween = prev && (sp.start - prev.end) > cfg.mergeGap;
    if (prev && !hasDropBetween && !longSilenceBetween) {
      prev.end = Math.max(prev.end, sp.end);
      prev.texts.push(...sp.texts);
    } else {
      merged.push({start: sp.start, end: sp.end, texts: [...sp.texts]});
    }
  }

  // 计算输出时间轴位置
  let outCursor = 0;
  const keeps = merged.map((k, idx) => {
    const start = +k.start.toFixed(3);
    const end = +k.end.toFixed(3);
    const dur = +(end - start).toFixed(3);
    const outStart = +outCursor.toFixed(3);
    outCursor += dur;
    const outEnd = +outCursor.toFixed(3);
    return {id: idx + 1, start, end, duration: dur, outStart, outEnd, text: k.texts.join(' ')};
  });

  // 构造剪除区间清单（含开头结尾空白、长停顿、口误/重录/语气词）
  const cuts = [];
  let cursor = 0;
  for (const k of keeps) {
    if (k.start - cursor > 0.05) {
      const gapStart = +cursor.toFixed(3);
      const gapEnd = k.start;
      const dropsInGap = dropped.filter(d => d.end > gapStart - 0.05 && d.start < gapEnd + 0.05);
      if (dropsInGap.length) {
        const prio = {ng: 4, retake: 3, flub: 2, filler: 1, empty: 0};
        const mainReason = dropsInGap.slice().sort((a, b) => (prio[b.reason] || 0) - (prio[a.reason] || 0))[0].reason;
        cuts.push({
          start: gapStart,
          end: gapEnd,
          duration: +(gapEnd - gapStart).toFixed(3),
          reason: mainReason,
          text: dropsInGap.map(d => d.text).join(' / '),
          note: dropsInGap.map(d => d.note).join('；'),
        });
      } else {
        cuts.push({
          start: gapStart,
          end: gapEnd,
          duration: +(gapEnd - gapStart).toFixed(3),
          reason: gapStart <= 0.05 ? 'leading_silence' : 'pause',
          text: '',
          note: gapStart <= 0.05 ? '片头起播空白' : `停顿气口 ${(gapEnd - gapStart).toFixed(2)}s`,
        });
      }
    }
    cursor = k.end;
  }
  if (validDur - cursor > 0.05) {
    const gapStart = +cursor.toFixed(3);
    const gapEnd = +validDur.toFixed(3);
    const dropsInTail = dropped.filter(d => d.end > gapStart - 0.05);
    cuts.push({
      start: gapStart,
      end: gapEnd,
      duration: +(gapEnd - gapStart).toFixed(3),
      reason: dropsInTail.length ? dropsInTail[0].reason : 'trailing_silence',
      text: dropsInTail.map(d => d.text).join(' / '),
      note: dropsInTail.length ? dropsInTail.map(d => d.note).join('；') : '片尾空白废片',
    });
  }

  const remappedCaptions = remapCaptions(keptDecisions, keeps);
  const estimatedDuration = +outCursor.toFixed(3);
  const savedSeconds = +Math.max(0, validDur - estimatedDuration).toFixed(3);

  return {
    version: 1,
    options: cfg,
    rawDuration: +validDur.toFixed(3),
    estimatedDuration,
    savedSeconds,
    stats: {
      totalRawSegments: cleaned.length,
      keptSegments: keptDecisions.length,
      droppedSpeechSegments: dropped.length,
      pauseCuts: cuts.filter(c => ['pause', 'leading_silence', 'trailing_silence'].includes(c.reason)).length,
      speechCuts: cuts.filter(c => !['pause', 'leading_silence', 'trailing_silence'].includes(c.reason)).length,
      keepClips: keeps.length,
    },
    keeps,
    cuts,
    remappedCaptions,
  };
}

// 将原片时间点映射到初剪后时间轴
export function mapRawTimeToCut(rawTime, keeps) {
  for (const k of keeps) {
    if (rawTime >= k.start && rawTime <= k.end) {
      return +(k.outStart + (rawTime - k.start)).toFixed(3);
    }
    if (rawTime < k.start) return k.outStart;
  }
  const last = keeps.at(-1);
  return last ? last.outEnd : 0;
}

export function remapCaptions(keptSegments, keeps) {
  const out = [];
  for (const seg of keptSegments) {
    // 找出覆盖该句的所有 keep 片段，取首尾映射到初剪轴
    const overlapping = keeps.filter(k => k.end > seg.start + 0.01 && k.start < seg.end - 0.01);
    if (!overlapping.length) continue;
    const first = overlapping[0], last = overlapping[overlapping.length - 1];
    const start = +(first.outStart + Math.max(0, seg.start - first.start)).toFixed(3);
    const end = +(last.outStart + Math.min(last.duration, Math.max(0, seg.end - last.start))).toFixed(3);
    if (end > start + 0.03) {
      out.push({start, end, text: seg.text});
    }
  }
  // 确保严格递增不重叠
  for (let i = 1; i < out.length; i++) {
    if (out[i].start < out[i - 1].end) {
      const mid = +((out[i].start + out[i - 1].end) / 2).toFixed(3);
      out[i - 1].end = Math.max(out[i - 1].start + 0.05, mid);
      out[i].start = out[i - 1].end;
      if (out[i].end <= out[i].start + 0.03) out[i].end = +(out[i].start + 0.05).toFixed(3);
    }
  }
  return out;
}

const REASON_ZH = {
  leading_silence: '片头空白',
  trailing_silence: '片尾空白',
  pause: '长停顿/气口',
  filler: '独立语气词',
  retake: '卡壳/重录',
  flub: '偏离文案/口误',
  ng: 'NG重来提示',
  empty: '空片段',
};

export function formatRoughCutReport(plan) {
  const lines = [
    '# 视频初剪清单（去停顿 / 去口误）',
    '',
    `- 原片时长：${plan.rawDuration.toFixed(2)} 秒`,
    `- 初剪预计时长：${plan.estimatedDuration.toFixed(2)} 秒（共剪除 **${plan.savedSeconds.toFixed(2)} 秒**）`,
    `- 剪除停顿/空白：${plan.stats.pauseCuts} 处｜剪除口误/重录/语气词：${plan.stats.speechCuts} 处｜保留片段：${plan.stats.keepClips} 段`,
    '',
    '> 提示：如需保留某段被误判的内容或补充剪除某段口误，可直接修改 `roughCut.json` 的 `keeps` 列表，再运行 `npm run rough-cut -- "单期目录" --apply`。原始原片只读不修改。',
    '',
    '## 拟剪除片段',
    '',
    '| 原片起止(秒) | 时长(秒) | 类型 | 识别文本 | 说明 |',
    '|---|---:|---|---|---|',
  ];
  if (!plan.cuts.length) {
    lines.push('| - | 0.00 | 无 | - | 原片节奏紧凑，无需剪除 |');
  } else {
    for (const c of plan.cuts) {
      lines.push(`| ${c.start.toFixed(2)} – ${c.end.toFixed(2)} | ${c.duration.toFixed(2)} | ${REASON_ZH[c.reason] || c.reason} | ${c.text || '（静音）'} | ${c.note} |`);
    }
  }
  lines.push('', '## 保留片段（初剪时间轴）', '', '| # | 原片起止(秒) | 初剪起止(秒) | 时长(秒) | 对应台词摘要 |', '|---:|---|---|---:|---|');
  for (const k of plan.keeps) {
    const preview = k.text.length > 44 ? `${k.text.slice(0, 44)}…` : k.text;
    lines.push(`| ${k.id} | ${k.start.toFixed(2)} – ${k.end.toFixed(2)} | ${k.outStart.toFixed(2)} – ${k.outEnd.toFixed(2)} | ${k.duration.toFixed(2)} | ${preview} |`);
  }
  return lines.join('\n') + '\n';
}

// 构造零爆音、音画精确同步的 FFmpeg 初剪滤镜命令参数
export function buildRoughCutFfmpegArgs(inputPath, keeps, outputPath, {fps = 30, audioFade = ROUGH_CUT_DEFAULTS.audioFade} = {}) {
  if (!Array.isArray(keeps) || !keeps.length) throw Error('初剪保留片段不能为空');
  const filters = [];
  const concatInputs = [];
  keeps.forEach((k, idx) => {
    const dur = Math.max(0.04, k.end - k.start);
    const fade = Math.min(audioFade, dur * 0.25);
    const fadeIn = idx === 0 && k.start <= 0.02 ? '' : `,afade=t=in:st=0:d=${fade.toFixed(4)}`;
    const fadeOut = `,afade=t=out:st=${Math.max(0, dur - fade).toFixed(4)}:d=${fade.toFixed(4)}`;
    filters.push(`[0:v:0]trim=start=${k.start}:end=${k.end},setpts=PTS-STARTPTS[v${idx}]`);
    filters.push(`[0:a:0]atrim=start=${k.start}:end=${k.end},asetpts=PTS-STARTPTS${fadeIn}${fadeOut}[a${idx}]`);
    concatInputs.push(`[v${idx}][a${idx}]`);
  });
  if (keeps.length === 1) {
    filters.push('[v0]null[vout]', '[a0]anull[aout]');
  } else {
    filters.push(`${concatInputs.join('')}concat=n=${keeps.length}:v=1:a=1[vout][aout]`);
  }
  return [
    '-v', 'error', '-y',
    '-i', inputPath,
    '-filter_complex', filters.join(';'),
    '-map', '[vout]', '-map', '[aout]',
    '-r', String(Number(fps.toFixed(3))),
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '256k',
    '-movflags', '+faststart',
    outputPath,
  ];
}
