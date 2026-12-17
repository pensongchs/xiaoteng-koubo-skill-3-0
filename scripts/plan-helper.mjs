#!/usr/bin/env node
// 跨平台确定性分镜骨架生成与自动修复工具（Codex / WorkBuddy / DeepSeek 通用）
// 核心作用：把容易因不同模型能力差异出错的时间边界、碰撞避让、非复述字幕、色调平衡与逐句 MG 覆盖交由确定性程序兜底，
// 让任何 AI 只需专注润色短词与选配素材，确保全平台稳定出片。
// 用法：
//   npm run plan:init -- "episodes/期名" [--force]   基于字幕生成可直接通过校验的 2.1 guided 分镜骨架
//   npm run plan:fix  -- "episodes/期名"             无损修复常见格式、标点、key、时间边界、overlay与色调问题
import {readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {mediaInfo, json, normalize, validateEpisode, lintDesign} from './episode-lib.mjs';
import {
  TONES, OPENING_FULL_SECONDS, BROLL_VISUALS,
  echoReason, isDataLabel, negative, numberOf, toneOfText, toneShares, planTiming,
} from '../templates/renderer/rules.mjs';

const CLEAN_CAPTION = s => String(s || '').replace(/[\p{P}\p{S}]+/gu, ' ').replace(/\s+/g, ' ').trim();

// 常见高信息量房产/决策关键词优先提取，用作字幕金色重点词 captions[].key
const PRIORITY_KEYS = [
  '首付', '月供', '总价', '房价', '利率', '预算', '价格', '佣金', '提成', '渠道', '成交', '税费', '成本',
  '通勤', '地铁', '学区', '学校', '医院', '配套', '地段', '板块', '区位', '流通', '变现', '远郊',
  '物业', '绿化', '电梯', '楼道', '车库', '车位', '公区', '门厅', '品质', '维护', '安保', '小区',
  '户型', '面积', '采光', '朝向', '楼层', '得房率', '装修', '自住', '居住', '刚需', '改善',
  '中介', '售楼部', '开发商', '案场', '新房', '二手', '看房', '买房', '踩坑', '避坑', '真相', '核心', '关键', '结论',
];

export function pickCaptionKey(rawText) {
  const text = CLEAN_CAPTION(rawText);
  if (!text) return '';
  // 1. 优先数字+单位
  const numMatch = text.match(/\d+(?:\.\d+)?(?:%|％|成|折|倍|万|亿|元|分钟|小时|天|个月|月|年|平米|平|㎡|米|公里|站|号线|套)?|[一二两三四五六七八九十]+(?:成|折|个|点|年|套|项)/);
  if (numMatch && numMatch[0].length <= 6 && text.includes(numMatch[0])) return numMatch[0];
  // 2. 房产高频关键词
  for (const kw of PRIORITY_KEYS) {
    if (text.includes(kw)) return kw;
  }
  // 3. 按空格分块取最具实义的 2–4 字片段
  const parts = text.split(/\s+/).filter(Boolean);
  const candidate = parts.slice().sort((a, b) => b.length - a.length)[0] || text;
  const clean = candidate.replace(/^[的了呢吧啊吗着过在是就都也很]+/, '');
  const base = clean.length >= 2 ? clean : candidate;
  if (base.length <= 4) return base;
  return base.slice(-3);
}

// 语义到 2–4 字非复述提炼词候选池（自动通过 echoReason 校验，绝不复述字幕）
const INSIGHT_POOLS = [
  [/首付|预算|总价|房价|多少钱|价格|便宜|贵/, ['资金红线', '成本底线', '账面实情', '真实花销'], 'bank'],
  [/月供|贷款|利率|利息|还款|按揭/, ['长期负荷', '现金流向', '金融杠杆', '还款压力'], 'receipt'],
  [/中介|带看|售楼部|案场|开发商|渠道|提成|佣金/, ['博弈格局', '利益链路', '成交逻辑', '真实机制'], 'family'],
  [/通勤|地铁|交通|高架|上班|分钟|公里|距离/, ['时间成本', '出行半径', '生活效率', '路网优势'], 'car'],
  [/学区|学校|教育|上学|孩子/, ['教育资源', '成长配套', '长期支撑', '家庭考量'], 'school'],
  [/物业|电梯|楼道|大堂|门厅|维护|安保|保安|管理/, ['服务成色', '长期保值', '归家质感', '运营水平'], 'building'],
  [/绿化|公园|小区|环境|配套|商场|超市|生活/, ['生活半径', '社区质感', '居住氛围', '日常体验'], 'tree'],
  [/车位|车库|停车/, ['泊车体验', '地库细节', '日常便利', '配比实况'], 'car'],
  [/户型|面积|楼层|朝向|采光|装修|居住|自住|格局/, ['空间舒适', '居住本质', '实住体验', '采光通透'], 'house'],
  [/不是|并非|别|不要|不能|没有|坑|骗|误区|错/, ['打破误区', '警惕陷阱', '认清本质', '别踩雷区'], 'stamp'],
  [/第一|第二|第三|首先|其次|最后|关键|核心|总结|结论/, ['核心判断', '决策抓手', '底层逻辑', '行动要点'], 'star'],
  [/涨|跌|涨幅|升值|贬值|投资|变现|流通|二手|新房/, ['流通价值', '资产成色', '供需逻辑', '长期走势'], 'up'],
];
const FALLBACK_INSIGHTS = ['核心要点', '底层逻辑', '理性拆解', '关键视角', '实战判断', '真实全貌', '决策基准', '避坑思路', '价值聚焦', '本质规律'];

export function distillCue(captionText, surroundingCaptions, usedTexts) {
  const text = CLEAN_CAPTION(captionText);
  // 若句中含有明确数字+单位，优先提取纯数据标签（白名单允许，直击重点）
  const numMatch = text.match(/(\d+(?:\.\d+)?(?:%|％|成|折|倍|万|亿|元|分钟|小时|天|个月|月|年|平米|平|㎡|米|公里|站|号线|套)|[一二两三四五六七八九十]+(?:成|折))/);
  let glyph = 'doc';
  for (const [re, , g] of INSIGHT_POOLS) {
    if (re.test(text)) { glyph = g; break; }
  }
  if (numMatch && isDataLabel(numMatch[1]) && !usedTexts.has(numMatch[1])) {
    usedTexts.add(numMatch[1]);
    return {text: numMatch[1], glyph};
  }
  const candidates = [];
  for (const [re, pool] of INSIGHT_POOLS) {
    if (re.test(text)) candidates.push(...pool);
  }
  candidates.push(...FALLBACK_INSIGHTS);
  for (const cand of candidates) {
    if (usedTexts.has(cand)) continue;
    const echoes = surroundingCaptions.some(c => echoReason(cand, c.text));
    if (!echoes) {
      usedTexts.add(cand);
      return {text: cand, glyph};
    }
  }
  // 兜底：组合安全短词，确保必不复述
  for (let n = 1; n <= 99; n++) {
    const fb = `要点解析`;
    if (!surroundingCaptions.some(c => echoReason(fb, c.text))) return {text: fb, glyph};
    const fb2 = `视角拆解`;
    if (!surroundingCaptions.some(c => echoReason(fb2, c.text))) return {text: fb2, glyph};
    break;
  }
  return {text: '核心视角', glyph};
}

function chooseVisualForGroup(group, {isOpening, prevVisual, prevAnchor, canBoard, boardCount}) {
  const joined = group.map(c => c.text).join(' ');
  const len = group.length;
  if (isOpening) {
    if (len === 1) return {visual: 'kinetic', anchor: 'left', overlay: true};
    return {visual: 'tags', anchor: 'left', overlay: true};
  }
  // 决定是否切入全屏讲解画布（每 4–5 组安排 1 次，且满足 >=5s 与持续时间 >=3.6s）
  const span = group.at(-1).end - group[0].start;
  if (canBoard && len >= 2 && len <= 4 && span >= 3.6 && prevVisual !== 'board' && boardCount < 3) {
    if (/以前|现在|旧|新|两种|对比|区别|误区|真相/.test(joined) && len >= 2 && len <= 3) {
      return {visual: 'board', anchor: 'board', boardTheme: boardCount % 2 === 0 ? 'gold' : 'paper', boardLayout: 'compare', overlay: false};
    }
    if (/预算|流程|步骤|因果|流向|第一|第二|成交|营销|环节/.test(joined)) {
      return {visual: 'board', anchor: 'board', boardTheme: boardCount % 2 === 0 ? 'gold' : 'paper', boardLayout: len >= 3 ? 'funnel' : 'steps', overlay: false};
    }
  }

  // 左右锚点交替，打破单侧疲劳
  const nextSide = prevAnchor === 'left' || prevAnchor === 'shoulder-left' ? 'right' : 'left';
  const nextShoulder = nextSide === 'right' ? 'shoulder-right' : 'shoulder-left';

  if (len === 1) {
    if (negative(joined) && prevVisual !== 'stamp') return {visual: 'stamp', anchor: nextShoulder, overlay: true};
    if (numberOf(joined) && prevVisual !== 'stat') return {visual: 'stat', anchor: nextSide, overlay: true};
    if (prevVisual === 'kinetic') return {visual: 'callout', anchor: nextShoulder, overlay: true};
    return {visual: 'kinetic', anchor: nextSide, overlay: true};
  }
  if (len === 2) {
    if (/对比|两种|区别|还是|以前|现在|一边|另一边/.test(joined) && prevVisual !== 'parallel') {
      return {visual: 'parallel', anchor: 'split', overlay: true};
    }
    if (numberOf(joined) && prevVisual !== 'ledger') {
      return {visual: 'ledger', anchor: nextSide, overlay: true};
    }
    if (prevVisual === 'ticker') return {visual: 'tags', anchor: nextSide, overlay: true};
    return {visual: 'ticker', anchor: nextSide, overlay: true};
  }
  // len 3 或 4：优先 combo（组合动效）与 tags（悬浮磨砂胶囊）交替，避免厚重卡片堆砌
  if (prevVisual === 'combo') return {visual: 'tags', anchor: nextSide, overlay: true};
  if (prevVisual === 'tags') return {visual: 'flow', anchor: nextSide, overlay: true};
  return {visual: 'combo', anchor: nextSide, overlay: true};
}

// 为整期字幕生成 100% 合法、逐句覆盖、色调均衡、零碰撞的 2.1 guided 分镜骨架
export function buildGuidedScaffold(plan, info) {
  const duration = info?.duration || plan.meta?.duration || 0;
  const fps = info?.fps || plan.meta?.fps || 30;
  const rawCaps = (plan.captions || []).filter(c => c && c.end > c.start && CLEAN_CAPTION(c.text));
  if (!rawCaps.length) throw Error('请先完成初剪或本地转写以获得字幕，再生成分镜骨架');

  const captions = rawCaps.map(c => {
    const text = CLEAN_CAPTION(c.text);
    const key = c.key && text.includes(c.key) ? c.key : pickCaptionKey(text);
    return {start: +Math.max(0, c.start).toFixed(3), end: +Math.min(duration, c.end).toFixed(3), text, key};
  });

  // 按时间与 5 秒分界线分组（前 5 秒一组，之后每组 1–3 句，兼顾停顿边界与节奏变化）
  const groups = [];
  let cur = [];
  for (let i = 0; i < captions.length; i++) {
    const cap = captions[i];
    const inOpening = cap.start < OPENING_FULL_SECONDS;
    if (!cur.length) {
      cur.push(cap);
      continue;
    }
    const prev = cur.at(-1);
    const prevInOpening = prev.start < OPENING_FULL_SECONDS;
    const gap = cap.start - prev.end;
    const span = cap.end - cur[0].start;
    const targetMax = prevInOpening ? 3 : (groups.length % 3 === 1 ? 3 : 2);
    // 跨越 5.0 秒边界、大停顿、时长足够或已达本组句数上限则切分新组
    if (prevInOpening !== inOpening || cur.length >= targetMax || span > 7.5 || gap > 1.2) {
      groups.push(cur);
      cur = [cap];
    } else {
      cur.push(cap);
    }
  }
  if (cur.length) groups.push(cur);

  // 确保全片在 >= 18s 时至少有 1 个 board 讲解画布刷新视觉
  const totalDur = captions.at(-1).end;
  const scenes = [];
  const usedTexts = new Set();
  const TONE_ROT = ['gold', 'ice', 'teal', 'ember', 'violet'];
  let prevVisual = null, prevAnchor = null, boardCount = 0, lastMorphEnd = -10;

  groups.forEach((group, gIdx) => {
    const from = +group[0].start.toFixed(3);
    const nextGroup = groups[gIdx + 1];
    const maxTo = nextGroup ? Math.min(duration, nextGroup[0].start - 0.02) : Math.min(duration, group.at(-1).end + 0.12);
    const to = +Math.max(from + 0.4, Math.min(maxTo, group.at(-1).end + 0.08)).toFixed(3);
    const isOpening = from < OPENING_FULL_SECONDS;
    const canBoard = !isOpening && from >= OPENING_FULL_SECONDS + 0.05 && (from - lastMorphEnd >= 2.2) && (gIdx < groups.length - 1 || to - from >= 3.5);
    const forceBoard = canBoard && totalDur >= 18 && boardCount === 0 && gIdx >= Math.floor(groups.length / 2) && group.length >= 2 && (to - from >= 3.5);

    let spec = forceBoard
      ? {visual: 'board', anchor: 'board', boardTheme: 'gold', boardLayout: group.length >= 3 ? 'funnel' : 'steps', overlay: false}
      : chooseVisualForGroup(group, {isOpening, prevVisual, prevAnchor, canBoard, boardCount});

    if (spec.visual === 'board') {
      boardCount++;
      lastMorphEnd = to;
    }

    const lo = Math.max(0, captions.indexOf(group[0]) - 1);
    const hi = Math.min(captions.length - 1, captions.indexOf(group.at(-1)) + 1);
    const around = captions.slice(lo, hi + 1);
    const items = group.map((cap, k) => {
      const {text, glyph} = distillCue(cap.text, around, usedTexts);
      const at = +Math.min(to - 0.15, Math.max(from + 0.08, cap.start + 0.08)).toFixed(3);
      return {text, at, glyph, sourceText: cap.text};
    });

    const joinedSource = group.map(c => c.text).join('');
    const semanticTone = toneOfText(joinedSource);
    const tone = semanticTone || TONE_ROT[gIdx % TONE_ROT.length];

    const isCinemaPortrait = (plan.meta?.style || ((plan.meta?.aspect || '9:16') === '9:16' ? 'cinema' : undefined)) === 'cinema';
    const TRANS = ['whip', 'shutter', 'zoom', 'flash', 'split', 'tilt'];
    const scene = {
      from,
      to,
      kind: 'type',
      visual: spec.visual,
      anchor: spec.anchor,
      overlay: spec.overlay,
      pip: isCinemaPortrait ? (spec.visual === 'board' ? 'hidden' : 'rect') : 'circle',
      tone,
      sourceText: joinedSource,
      items,
    };
    if (isCinemaPortrait && !spec.overlay) scene.transition = TRANS[gIdx % TRANS.length];
    if (spec.boardTheme) scene.boardTheme = spec.boardTheme;
    if (spec.boardLayout) scene.boardLayout = spec.boardLayout;
    scenes.push(scene);

    prevVisual = spec.visual;
    prevAnchor = spec.anchor;
  });

  const resolvedStyle = plan.meta?.style || ((plan.meta?.aspect || '9:16') === '9:16' ? 'cinema' : undefined);
  const introTitle = (plan.meta?.title || captions[0]?.text || '').slice(0, 10);
  const autoIntro = resolvedStyle === 'cinema' && !plan.meta?.intro && introTitle
    ? {from: 0.08, to: Math.min(3.3, Math.max(2.2, (captions[1]?.end ?? 3.2))), badge: '深度观察', headline: introTitle, subline: captions[1]?.text?.slice(0, 12) || ''}
    : plan.meta?.intro;

  const nextPlan = {
    ...plan,
    meta: {
      ...plan.meta,
      duration,
      fps,
      editorial: 'guided',
      style: resolvedStyle,
      ...(autoIntro ? {intro: autoIntro} : {}),
    },
    captions,
    scenes,
  };
  return repairShotPlan(nextPlan, info).plan;
}

// 确定性自动修复器：无损修复常见格式、字幕标点/key、时间边界、overlay、色调集中与音画边界问题
export function repairShotPlan(plan, info) {
  const fixed = structuredClone(plan);
  const changes = [];
  const duration = info?.duration ?? fixed.meta?.duration ?? 0;
  const fps = info?.fps ?? fixed.meta?.fps ?? 30;

  if (info) {
    if (Math.abs((fixed.meta.duration || 0) - duration) > 1 / fps + 0.01) {
      fixed.meta.duration = duration;
      changes.push(`同步 meta.duration = ${duration.toFixed(3)}`);
    }
    if (Math.abs((fixed.meta.fps || 0) - fps) > 0.01) {
      fixed.meta.fps = fps;
      changes.push(`同步 meta.fps = ${fps.toFixed(3)}`);
    }
  }

  // 1. 修复字幕标点与缺失的 key
  fixed.captions = (fixed.captions || []).map((c, idx) => {
    const cleaned = CLEAN_CAPTION(c.text);
    const next = {...c, text: cleaned};
    if (cleaned !== c.text) changes.push(`字幕${idx + 1}去除标点`);
    if (!next.key || !next.text.includes(next.key)) {
      next.key = pickCaptionKey(next.text);
      changes.push(`字幕${idx + 1}补全重点词 key=「${next.key}」`);
    }
    if (duration > 0 && next.end > duration) next.end = +duration.toFixed(3);
    return next;
  });

  // 2. 排序并修复镜头时间重叠、overlay 一致性、前5秒保护、子项时间钳制
  const scenes = (fixed.scenes || []).slice().sort((a, b) => a.from - b.from);
  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i];
    if (i > 0 && s.from < scenes[i - 1].to) {
      s.from = +scenes[i - 1].to.toFixed(3);
      changes.push(`镜头${i + 1}起点后移至 ${s.from}s 以消除重叠`);
    }
    if (duration > 0 && s.to > duration) {
      s.to = +duration.toFixed(3);
      changes.push(`镜头${i + 1}终点钳制至片尾 ${s.to}s`);
    }
    if (s.visual) {
      const isBroll = BROLL_VISUALS.has(s.visual);
      if (isBroll && s.from < OPENING_FULL_SECONDS) {
        if (s.to > OPENING_FULL_SECONDS + 1.2) {
          s.from = OPENING_FULL_SECONDS;
          changes.push(`镜头${i + 1}（${s.visual}）起点调整至 ${OPENING_FULL_SECONDS}s 以保护前5秒真人全屏`);
        } else {
          s.visual = 'combo';
          s.anchor = 'left';
          s.overlay = true;
          delete s.boardTheme;
          delete s.boardLayout;
          changes.push(`镜头${i + 1}位于前5秒内，自动转为真人同屏 combo`);
        }
      }
      const expectOverlay = !BROLL_VISUALS.has(s.visual);
      if (s.overlay !== expectOverlay) {
        s.overlay = expectOverlay;
        changes.push(`镜头${i + 1}（${s.visual}）修正 overlay=${expectOverlay}`);
      }
      if (!expectOverlay && s.pip === 'hidden') {
        s.pip = 'circle';
        changes.push(`镜头${i + 1}（${s.visual}）修正 pip='circle'`);
      }
      if (s.placement) {
        delete s.placement;
        changes.push(`镜头${i + 1}移除 guided 模式不允许的 placement`);
      }
    }
    for (const [j, it] of (s.items || []).entries()) {
      const clamped = +Math.min(Math.max(s.from, s.to - 0.08), Math.max(s.from, Number(it.at) || s.from)).toFixed(3);
      if (Math.abs(clamped - (Number(it.at) || 0)) > 0.001) {
        it.at = clamped;
        changes.push(`镜头${i + 1}子项${j + 1}时间钳制至 ${clamped}s`);
      }
    }
    for (const [j, sl] of (s.slides || []).entries()) {
      const clamped = +Math.min(Math.max(s.from, s.to - 0.08), Math.max(s.from, Number(sl.at) || s.from)).toFixed(3);
      if (Math.abs(clamped - (Number(sl.at) || 0)) > 0.001) {
        sl.at = clamped;
        changes.push(`镜头${i + 1}轮播${j + 1}时间钳制至 ${clamped}s`);
      }
    }
  }
  fixed.scenes = scenes;

  // 3. 自动均衡色调多样性（防止单一色调超 60% 报错）
  if (duration >= 15 && scenes.length >= 3) {
    const T = planTiming(fixed);
    const shares = toneShares(T);
    const entries = Object.entries(shares);
    if (entries.length && entries[0][1] > 0.52) {
      const rot = Object.keys(TONES);
      scenes.forEach((s, idx) => {
        if (!s.tone || s.tone === entries[0][0]) {
          if (idx % 2 === 1) s.tone = rot[(idx + 1) % rot.length];
        }
      });
      changes.push('自动轮换部分镜头色调以满足色彩多样性要求');
    }
  }

  return {plan: fixed, changes};
}

export function formatStoryboardTable(plan) {
  const lines = [
    '# 本期素材出场表与分镜节奏总览',
    '',
    '> 已由 `plan:init` 自动生成逐句覆盖的 2.1 分镜骨架。建议在场景化/具象镜头中升级为 `footage`（实景视频）或 `card-stream`（3D 图片卡片流），并润色卡片短词使其更具表达张力。',
    '',
    '| # | 起止(秒) | 样式(visual) | 锚点 | 色调 | 对应台词摘录 | 建议升级方向 |',
    '|---:|---|---|---|---|---|---|',
  ];
  (plan.scenes || []).forEach((s, i) => {
    const hint = s.visual === 'board'
      ? `全屏讲解画布（${s.boardLayout || 'steps'}）`
      : s.from >= OPENING_FULL_SECONDS && /小区|电梯|楼道|车库|公园|地铁|售楼|客厅|户型|街景|楼盘/.test(s.sourceText || '')
        ? '场景化句段：建议优先升级为 footage 实拍或 card-stream 图片卡片流'
        : '真人同屏磨砂 MG（已逐句覆盖）';
    const preview = (s.sourceText || '').slice(0, 24) + ((s.sourceText || '').length > 24 ? '…' : '');
    lines.push(`| ${i + 1} | ${s.from.toFixed(1)}–${s.to.toFixed(1)} | \`${s.visual || s.kind}\` | ${s.anchor || '-'} | ${s.tone || 'auto'} | ${preview} | ${hint} |`);
  });
  return lines.join('\n') + '\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {values, positionals} = parseArgs({
    allowPositionals: true,
    options: {
      mode: {type: 'string', default: 'init'},
      force: {type: 'boolean'},
    },
  });
  const dirArg = positionals[0];
  if (!dirArg) {
    console.error('用法：node scripts/plan-helper.mjs "episodes/期名" --mode init|fix [--force]');
    process.exit(1);
  }
  const dir = path.resolve(dirArg);
  const local = await json(path.join(dir, 'inputs.local.json'));
  const planPath = path.join(dir, 'shotPlan.json');
  const plan = await json(planPath);
  const info = mediaInfo(path.resolve(dir, local.source));

  if (values.mode === 'init') {
    if (plan.scenes?.length && !values.force) {
      console.log(`本期已有 ${plan.scenes.length} 段镜头；如需重生成骨架请加 --force，或运行 --mode fix 修复现有方案。`);
      process.exit(0);
    }
    const next = buildGuidedScaffold(plan, info);
    await writeFile(planPath, JSON.stringify(next, null, 2) + '\n');
    await writeFile(path.join(dir, '素材出场表.md'), formatStoryboardTable(next));
    const transcript = await readFile(path.join(dir, '文案.md'), 'utf8').catch(() => '');
    const mergedText = transcript.trim() ? transcript : next.captions.map(c => c.text).join('，');
    if (!transcript.trim()) await writeFile(path.join(dir, '文案.md'), mergedText + '\n');
    const registry = await json(path.join(dir, 'assets/index.json')).catch(() => ({version: 1, assets: []}));
    try {
      validateEpisode({plan: next, registry}, info, mergedText);
      const {errors, warnings} = lintDesign({plan: next, registry});
      console.log(`✓ 已生成 2.1 逐句分镜骨架：${next.scenes.length} 段镜头，覆盖 ${next.captions.length} 条字幕。`);
      console.log(`→ 已写入 shotPlan.json 与 素材出场表.md`);
      if (errors.length) console.log(`当前待处理项（${errors.length}）：${errors.slice(0, 3).join('；')}`);
      else console.log(`静态自检：0 报错${warnings.length ? `（${warnings.length} 条优化提示）` : ''}，可直接润色文字或升级实景 B-roll。`);
    } catch (err) {
      console.log(`✓ 骨架已生成（${next.scenes.length} 段镜头），校验提示：${err.message}`);
    }
  } else if (values.mode === 'fix') {
    const {plan: repaired, changes} = repairShotPlan(plan, info);
    await writeFile(planPath, JSON.stringify(repaired, null, 2) + '\n');
    if (!changes.length) console.log('未发现需要自动修复的格式/边界问题。');
    else {
      console.log(`✓ 已自动修复 ${changes.length} 项：`);
      for (const c of changes.slice(0, 12)) console.log(`  - ${c}`);
      if (changes.length > 12) console.log(`  - ...另 ${changes.length - 12} 项`);
    }
  } else {
    throw Error(`不支持的 mode：${values.mode}（可选 init 或 fix）`);
  }
}
