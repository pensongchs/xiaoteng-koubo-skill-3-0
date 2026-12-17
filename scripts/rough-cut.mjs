#!/usr/bin/env node
// 视频制作前初剪脚本（去停顿、去口误/重录/语气词，原始原片严格只读不修改）
// 用法：
//   1. 生成初剪方案与审核清单：npm run rough-cut:plan -- "episodes/期名" [--transcript "文案.md"] [--max-pause 0.45] [--silence-db -42]
//   2. 执行初剪输出 work/rough-cut.mp4 并重映射字幕时间轴：npm run rough-cut -- "episodes/期名" --apply
//   3. 一键规划并执行初剪：npm run rough-cut -- "episodes/期名" --apply
//   4. 还原回原始原片：npm run rough-cut -- "episodes/期名" --restore
import {mkdtemp, rm, mkdir, readFile, writeFile, access, realpath} from 'node:fs/promises';
import {execFileSync, spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {parseArgs} from 'node:util';
import path from 'node:path';
import {installWhisperCpp, downloadWhisperModel, transcribe} from '@remotion/install-whisper-cpp';
import {root, json, mediaInfo, parseSrt} from './episode-lib.mjs';
import {ROUGH_CUT_DEFAULTS, parseSilenceIntervals, planRoughCut, formatRoughCutReport, buildRoughCutFfmpegArgs, remapCaptions} from './rough-cut-lib.mjs';

const {values, positionals} = parseArgs({
  allowPositionals: true,
  options: {
    plan: {type: 'boolean'},
    apply: {type: 'boolean'},
    restore: {type: 'boolean'},
    force: {type: 'boolean'},
    transcript: {type: 'string'},
    'raw-srt': {type: 'string'},
    'max-pause': {type: 'string'},
    'silence-db': {type: 'string'},
    'keep-pad': {type: 'string'},
    'merge-gap': {type: 'string'},
    gpu: {type: 'boolean'},
    verbose: {type: 'boolean'},
    'whisper-path': {type: 'string'},
    'model-folder': {type: 'string'},
    'whisper-version': {type: 'string', default: '1.7.4'},
    model: {type: 'string', default: 'small'},
  },
});

if (!positionals[0]) {
  throw Error('用法：npm run rough-cut -- "单期目录" [--plan | --apply | --restore] [--max-pause 0.45] [--silence-db -42]');
}

const dir = path.resolve(positionals[0]);
const localPath = path.join(dir, 'inputs.local.json');
const planPath = path.join(dir, 'shotPlan.json');
const cutPlanPath = path.join(dir, 'roughCut.json');
const rawCachePath = path.join(dir, 'work', 'raw-transcript.json');
const reportPath = path.join(dir, '初剪清单.md');
const local = await json(localPath);
const shotPlan = await json(planPath);

const exists = p => access(p).then(() => true, () => false);
const clock = t => {
  const ms = Math.round(t * 1000);
  return `${String(Math.floor(ms / 3600000)).padStart(2, '0')}:${String(Math.floor(ms / 60000) % 60).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
};

// 还原模式：切回原始只读原片
if (values.restore) {
  if (!local.rawSource) {
    console.log('当前单期尚未使用初剪源片，无需还原。');
    process.exit(0);
  }
  const rawSource = path.resolve(dir, local.rawSource);
  const info = mediaInfo(rawSource);
  local.source = local.rawSource;
  delete local.rawSource;
  shotPlan.meta.duration = info.duration;
  shotPlan.meta.fps = info.fps;
  shotPlan.meta.sourceSize = [info.width, info.height];
  shotPlan.meta.sourceRotation = info.rotation;
  delete shotPlan.meta.roughCut;
  await writeFile(localPath, JSON.stringify(local, null, 2) + '\n');
  await writeFile(planPath, JSON.stringify(shotPlan, null, 2) + '\n');
  console.log(`已还原回原始原片：${rawSource}（${info.duration.toFixed(2)}秒）`);
  process.exit(0);
}

const rawSource = path.resolve(dir, local.rawSource || local.source);
const rawInfo = mediaInfo(rawSource);
if (!rawInfo.hasAudio) throw Error('原片没有音轨，无法执行初剪分析');

const options = {
  maxPause: values['max-pause'] ? Number(values['max-pause']) : ROUGH_CUT_DEFAULTS.maxPause,
  silenceDb: values['silence-db'] ? Number(values['silence-db']) : null,
  keepPad: values['keep-pad'] ? Number(values['keep-pad']) : ROUGH_CUT_DEFAULTS.keepPad,
  mergeGap: values['merge-gap'] ? Number(values['merge-gap']) : ROUGH_CUT_DEFAULTS.mergeGap,
};

function detectAdaptiveSilenceDb(wavPath) {
  const v = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', wavPath, '-af', 'volumedetect', '-f', 'null', '-'], {encoding: 'utf8'});
  const m = `${v.stdout || ''}\n${v.stderr || ''}`.match(/mean_volume:\s*(-?[\d.]+)\s*dB/);
  const meanDb = m ? Number(m[1]) : -26;
  // 依据室内底噪自适应：高响度室内口播（如 -22dB）阈值约 -31dB，安静棚录自动下探至 -42dB
  return Math.max(-44, Math.min(-29, Math.round(meanDb - 9)));
}

async function extractRawAnalysis() {
  if (!values.force && !values['raw-srt'] && await exists(rawCachePath)) {
    const cached = await json(rawCachePath);
    if (cached.rawSource === rawSource && Array.isArray(cached.segments) && cached.segments.length) {
      return cached;
    }
  }
  const work = await mkdtemp(path.join(tmpdir(), 'koubo-roughcut-'));
  const prevCwd = process.cwd();
  try {
    const wav = path.join(work, 'audio.wav');
    execFileSync('ffmpeg', ['-v', 'error', '-i', rawSource, '-map', '0:a:0', '-af', 'aresample=async=1:first_pts=0', '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wav]);
    const effSilenceDb = options.silenceDb ?? detectAdaptiveSilenceDb(wav);
    const minSilDur = Math.min(ROUGH_CUT_DEFAULTS.silenceMin, Math.max(0.20, options.maxPause * 0.78));
    const det = spawnSync('ffmpeg', ['-hide_banner', '-i', wav, '-af', `silencedetect=noise=${effSilenceDb}dB:d=${minSilDur.toFixed(2)}`, '-f', 'null', '-'], {encoding: 'utf8'});
    if (det.status !== 0) throw Error('静音检测失败，请检查 FFmpeg');
    const silenceIntervals = parseSilenceIntervals(det.stderr, rawInfo.duration);

    let segments = [];
    if (values['raw-srt']) {
      segments = parseSrt(await readFile(path.resolve(values['raw-srt']), 'utf8'));
    } else if (!local.rawSource && shotPlan.captions?.length && !values.force) {
      segments = shotPlan.captions.map(c => ({start: c.start, end: c.end, text: c.text}));
    } else {
      const version = values['whisper-version'];
      const whisperPath = path.resolve(values['whisper-path'] || path.join(root, '.runtime/whisper.cpp'));
      const modelFolder = path.resolve(values['model-folder'] || whisperPath);
      await mkdir(path.dirname(whisperPath), {recursive: true});
      process.chdir(work);
      await installWhisperCpp({version, to: whisperPath, printOutput: true});
      await downloadWhisperModel({model: values.model, folder: modelFolder, printOutput: true});
      const result = await transcribe({
        inputPath: wav,
        whisperPath,
        whisperCppVersion: version,
        model: values.model,
        modelFolder,
        language: 'zh',
        tokenLevelTimestamps: false,
        tokensPerItem: 12,
        additionalArgs: values.gpu ? [] : ['-ng'],
        printOutput: !!values.verbose,
      });
      segments = result.transcription
        .map(c => ({start: c.offsets.from / 1000, end: Math.min(rawInfo.duration, c.offsets.to / 1000), text: c.text.trim()}))
        .filter(c => c.text && c.end > c.start);
    }

    if (!segments.length) throw Error('未检测到有效语音句段，无法生成初剪方案');
    const data = {rawSource, duration: rawInfo.duration, silenceIntervals, segments};
    await mkdir(path.dirname(rawCachePath), {recursive: true});
    await writeFile(rawCachePath, JSON.stringify(data, null, 2) + '\n');
    return data;
  } finally {
    process.chdir(prevCwd);
    await rm(work, {recursive: true, force: true});
  }
}

const needPlan = values.plan || !values.apply || !(await exists(cutPlanPath)) || values.force;
let cutPlan;

if (needPlan) {
  const transcriptPath = values.transcript ? path.resolve(values.transcript) : path.join(dir, '文案.md');
  const transcript = await readFile(transcriptPath, 'utf8').catch(() => '');
  const raw = await extractRawAnalysis();
  cutPlan = planRoughCut({
    segments: raw.segments,
    silenceIntervals: raw.silenceIntervals,
    duration: rawInfo.duration,
    transcript,
    options,
  });
  await writeFile(cutPlanPath, JSON.stringify(cutPlan, null, 2) + '\n');
  await writeFile(reportPath, formatRoughCutReport(cutPlan));
  console.log(`初剪方案已生成：${cutPlanPath}`);
  console.log(`审核清单已生成：${reportPath}`);
  console.log(`原片 ${cutPlan.rawDuration.toFixed(2)}s → 初剪预计 ${cutPlan.estimatedDuration.toFixed(2)}s（剪除 ${cutPlan.savedSeconds.toFixed(2)}s：停顿 ${cutPlan.stats.pauseCuts} 处，口误/重录/语气词 ${cutPlan.stats.speechCuts} 处，保留 ${cutPlan.stats.keepClips} 段）。`);
} else {
  cutPlan = await json(cutPlanPath);
}

if (!values.apply) {
  console.log('请审阅「初剪清单.md」或按需微调 roughCut.json 后，运行：npm run rough-cut -- "单期目录" --apply');
  process.exit(0);
}

if (!Array.isArray(cutPlan.keeps) || !cutPlan.keeps.length) {
  throw Error('roughCut.json 中没有保留片段（keeps 为空），已中止初剪导出');
}

// 重新校验人工微调后的 keeps，保证有序且不越界
const normalizedKeeps = [];
let outCursor = 0;
for (const [i, k] of cutPlan.keeps.entries()) {
  const s = Math.max(0, Number(k.start));
  const e = Math.min(rawInfo.duration, Number(k.end));
  if (!(e > s + 0.03)) continue;
  const dur = +(e - s).toFixed(3);
  normalizedKeeps.push({id: i + 1, start: +s.toFixed(3), end: +e.toFixed(3), duration: dur, outStart: +outCursor.toFixed(3), outEnd: +(outCursor + dur).toFixed(3), text: k.text || ''});
  outCursor += dur;
}
if (!normalizedKeeps.length) throw Error('有效保留片段为空');

const workDir = path.join(dir, 'work');
await mkdir(workDir, {recursive: true});
const cutOutput = path.join(workDir, 'rough-cut.mp4');
const rawReal = await realpath(rawSource).catch(() => rawSource);
const outReal = await realpath(cutOutput).catch(() => cutOutput);
if (rawReal === outReal) throw Error('初剪输出不能覆盖原始原片');

const ffArgs = buildRoughCutFfmpegArgs(rawSource, normalizedKeeps, cutOutput, {fps: rawInfo.fps});
console.log(`正在执行初剪（保留 ${normalizedKeeps.length} 段，零爆音平滑过渡）...`);
execFileSync('ffmpeg', ffArgs, {stdio: 'pipe'});
execFileSync('ffmpeg', ['-v', 'error', '-i', cutOutput, '-f', 'null', '-'], {stdio: 'pipe'});

const cutInfo = mediaInfo(cutOutput);
if (!cutInfo.hasAudio) throw Error('初剪成片缺少音轨');

// 将有效字幕重映射到初剪时间轴（若已有 rawCache，结合人工微调后的 keeps 重新映射）
let finalCaptions = cutPlan.remappedCaptions || [];
if (await exists(rawCachePath)) {
  const raw = await json(rawCachePath);
  const keptRaw = raw.segments.filter(seg => normalizedKeeps.some(k => k.end > seg.start + 0.05 && k.start < seg.end - 0.05));
  if (keptRaw.length) finalCaptions = remapCaptions(keptRaw, normalizedKeeps);
}
finalCaptions = finalCaptions
  .map(c => ({start: Math.max(0, Math.min(cutInfo.duration, c.start)), end: Math.max(0, Math.min(cutInfo.duration, c.end)), text: c.text}))
  .filter(c => c.end > c.start + 0.02);

// 更新单期配置：保留 rawSource 指向只读原片，source 切换为 work/rough-cut.mp4
local.rawSource = local.rawSource || local.source;
local.source = 'work/rough-cut.mp4';
await writeFile(localPath, JSON.stringify(local, null, 2) + '\n');

if (finalCaptions.length) {
  await writeFile(path.join(dir, '字幕.srt'), finalCaptions.map((c, i) => `${i + 1}\n${clock(c.start)} --> ${clock(c.end)}\n${c.text}\n`).join('\n'));
  shotPlan.captions = finalCaptions;
}
shotPlan.meta.duration = cutInfo.duration;
shotPlan.meta.fps = cutInfo.fps;
shotPlan.meta.sourceSize = [cutInfo.width, cutInfo.height];
shotPlan.meta.sourceRotation = cutInfo.rotation;
shotPlan.meta.roughCut = {
  applied: true,
  rawDuration: +rawInfo.duration.toFixed(3),
  cutDuration: +cutInfo.duration.toFixed(3),
  savedSeconds: +Math.max(0, rawInfo.duration - cutInfo.duration).toFixed(3),
  keepClips: normalizedKeeps.length,
  cutsCount: (cutPlan.cuts || []).length,
};
await writeFile(planPath, JSON.stringify(shotPlan, null, 2) + '\n');

console.log(`初剪完成并验证通过：${cutOutput}`);
console.log(`原片 ${rawInfo.duration.toFixed(2)}s → 初剪版 ${cutInfo.duration.toFixed(2)}s（节省 ${Math.max(0, rawInfo.duration - cutInfo.duration).toFixed(2)}s），原片只读未改动。`);
console.log(`已更新 inputs.local.json（rawSource 保留原片）、shotPlan.json 与 字幕.srt（${finalCaptions.length} 条）。`);
