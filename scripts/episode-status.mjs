#!/usr/bin/env node
// 跨平台单期制作状态机（Codex / WorkBuddy / DeepSeek 通用）
// 随时运行：npm run status -- "episodes/期名" [--json]
// 作用：确定性检查当前制作进度，并输出唯一明确的 NEXT_ACTION，防止不同 AI 客户端跳步、漏音效或卡在校验循环里。
import {access, readFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {loadEpisode, mediaInfo, validateEpisode, lintDesign, json} from './episode-lib.mjs';
import {guidedRhythmReport} from '../templates/renderer/rules.mjs';

const exists = p => access(p).then(() => true, () => false);

export async function inspectEpisodeStatus(directory) {
  const dir = path.resolve(directory);
  const rel = path.relative(process.cwd(), dir) || directory;
  const steps = [];
  let nextAction = '';

  const hasLocal = await exists(path.join(dir, 'inputs.local.json'));
  const hasPlan = await exists(path.join(dir, 'shotPlan.json'));
  if (!hasLocal || !hasPlan) {
    steps.push({step: 1, name: '建单期', status: 'TODO', detail: '缺少 inputs.local.json 或 shotPlan.json'});
    return {
      dir,
      readyToRender: false,
      steps,
      nextAction: `npm run episode -- "${rel}" --source "<原片绝对路径>" --transcript "<文案.md绝对路径>"`,
    };
  }

  const local = await json(path.join(dir, 'inputs.local.json'));
  const plan = await json(path.join(dir, 'shotPlan.json'));
  const sourcePath = path.resolve(dir, local.source);
  const info = mediaInfo(sourcePath);
  steps.push({
    step: 1,
    name: '建单期',
    status: 'DONE',
    detail: `画幅 ${plan.meta?.aspect || 'auto'}｜${info.duration.toFixed(2)}s / ${info.fps.toFixed(2)}fps`,
  });

  // 2. 初剪状态
  const hasRoughPlan = await exists(path.join(dir, 'roughCut.json'));
  const roughApplied = !!plan.meta?.roughCut?.applied || !!local.rawSource;
  if (roughApplied) {
    steps.push({
      step: 2,
      name: '制作前初剪',
      status: 'DONE',
      detail: `已剪除 ${plan.meta?.roughCut?.savedSeconds ?? 0}s（原始原片保留于 rawSource）`,
    });
  } else if (hasRoughPlan) {
    steps.push({
      step: 2,
      name: '制作前初剪',
      status: 'NEXT',
      detail: '已生成 roughCut.json 与 初剪清单.md，待确认并执行 --apply',
    });
    if (!nextAction) nextAction = `核对「初剪清单.md」后运行：npm run rough-cut -- "${rel}" --apply`;
  } else if ((plan.scenes || []).length > 0) {
    steps.push({step: 2, name: '制作前初剪', status: 'SKIP', detail: '已直接进入分镜编排（跳过初剪）'});
  } else {
    steps.push({step: 2, name: '制作前初剪', status: 'NEXT', detail: '尚未运行初剪（如原片已剪好可跳过）'});
    if (!nextAction) nextAction = `npm run rough-cut:plan -- "${rel}"`;
  }

  // 3. 字幕状态
  const capCount = (plan.captions || []).length;
  if (capCount > 0) {
    steps.push({step: 3, name: '字幕时间码', status: 'DONE', detail: `${capCount} 条字幕`});
  } else {
    steps.push({step: 3, name: '字幕时间码', status: 'TODO', detail: '尚无字幕'});
    if (!nextAction) nextAction = `npm run transcribe -- "${rel}"`;
  }

  // 4. 分镜方案
  const sceneCount = (plan.scenes || []).length;
  if (sceneCount > 0) {
    const r = guidedRhythmReport(plan);
    steps.push({
      step: 4,
      name: '逐句分镜方案',
      status: 'DONE',
      detail: `${sceneCount} 段镜头｜逐句覆盖率 ${Math.round(r.coverage * 100)}%｜非卡片/组合 ${r.nonCardCount}｜B-roll ${r.brollCount}`,
    });
  } else {
    steps.push({step: 4, name: '逐句分镜方案', status: 'TODO', detail: '尚未生成镜头编排'});
    if (!nextAction) nextAction = `npm run plan:init -- "${rel}"`;
  }

  // 5. 音效与律动配乐轨
  const sfxCount = (plan.sfx || []).length;
  const hasBgm = !!plan.music?.file;
  if (sfxCount > 0) {
    steps.push({step: 5, name: '抓耳音效与配乐', status: 'DONE', detail: `${sfxCount} 个音效卡点${hasBgm ? `｜配乐 ${plan.music.file}` : ''}`});
  } else {
    steps.push({step: 5, name: '抓耳音效与配乐', status: 'TODO', detail: '尚未生成 4.0 音效包与 112BPM 律动配乐'});
    if (!nextAction) nextAction = `npm run sfx:fetch -- "${rel}" && npm run sfx:plan -- "${rel}"`;
  }

  // 5b. 人物透明抠像（若使用了 cutout 且在 macOS 上）
  const needsMatte = (plan.scenes || []).some(s => s.pip === 'cutout');
  if (needsMatte) {
    const hasMatte = !!local.matte && await exists(path.resolve(dir, local.matte));
    if (hasMatte) {
      steps.push({step: 6, name: '人物透明抠像', status: 'DONE', detail: `已就绪（${local.matte}）`});
    } else if (process.platform === 'darwin') {
      steps.push({step: 6, name: '人物透明抠像', status: 'NEXT', detail: '方案含 cutout 抠像镜头，待运行 Apple Vision 硬件抠像'});
      if (!nextAction) nextAction = `npm run matte -- "${rel}"`;
    } else {
      steps.push({step: 6, name: '人物透明抠像', status: 'SKIP', detail: '非 macOS 环境，渲染时自动降级为竖向无裁头黄金小窗'});
    }
  }

  // 6. 静态校验
  let errors = [];
  let warnings = [];
  if (capCount > 0 && sceneCount > 0) {
    try {
      const ep = await loadEpisode(dir);
      const transcript = await readFile(path.join(dir, '文案.md'), 'utf8').catch(() => '');
      validateEpisode(ep, info, transcript);
      const lint = lintDesign(ep);
      errors = lint.errors;
      warnings = lint.warnings;
    } catch (err) {
      errors = [err.message];
    }
  }
  const checkPassed = capCount > 0 && sceneCount > 0 && errors.length === 0;
  steps.push({
    step: 6,
    name: '静态校验',
    status: checkPassed ? 'DONE' : (sceneCount > 0 ? 'NEXT' : 'TODO'),
    detail: checkPassed
      ? `0 报错（${warnings.length} 条提示）`
      : errors.length ? `${errors.length} 项报错：${errors[0]}` : '待生成分镜后校验',
  });
  if (!nextAction && !checkPassed && sceneCount > 0) {
    nextAction = `npm run plan:fix -- "${rel}" && npm run check:episode -- "${rel}"`;
  }

  // 7. 成片交付
  const hasFinal = await exists(path.join(dir, 'out', '成片.mp4'));
  const hasReport = await exists(path.join(dir, 'out', '导出检查.json'));
  steps.push({
    step: 7,
    name: '成片导出',
    status: hasFinal && hasReport ? 'DONE' : 'TODO',
    detail: hasFinal ? 'out/成片.mp4 已就绪' : '待抽查代表静帧后正式导出',
  });
  if (!nextAction) {
    nextAction = hasFinal && hasReport
      ? '全部步骤已完成，可直接向用户交付 out/成片.mp4'
      : `npm run render -- "${rel}"`;
  }

  return {dir, readyToRender: checkPassed, errors, warnings, steps, nextAction};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const dirArg = args.find(a => !a.startsWith('--'));
  if (!dirArg) {
    console.error('用法：npm run status -- "episodes/期名" [--json]');
    process.exit(1);
  }
  const report = await inspectEpisodeStatus(dirArg);
  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
    process.exit(0);
  }
  console.log(`=== 单期进度：${path.basename(report.dir)} ===`);
  for (const s of report.steps) {
    console.log(`[${s.status.padEnd(4)}] ${s.step}. ${s.name} — ${s.detail}`);
  }
  if (report.errors?.length > 1) {
    console.log('\n前 5 项报错：');
    for (const e of report.errors.slice(0, 5)) console.log(`  ✗ ${e}`);
  }
  console.log(`\nNEXT_ACTION: ${report.nextAction}`);
}
