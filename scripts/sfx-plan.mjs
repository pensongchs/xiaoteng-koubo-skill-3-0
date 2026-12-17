#!/usr/bin/env node
// 规划阶段自动生成音效轨与默认律动 BGM：node scripts/sfx-plan.mjs "episodes/期名" [--dry]
// 读本期 shotPlan.json，按画面动作（章节重低音 Boom、档案快门 Shutter、光学拉帘、人物窗缩放、卡片入场、打勾/划掉、金句卡）
// 找到本期已登记的音效（assets/index.json 中 tags: sfx:<类别>，用 scripts/fetch-sfx.mjs 一键生成），
// 起播时间 = 动作时间 − 音效峰值偏移，写回 plan.sfx；若尚未设置 plan.music 且已登记 BGM，一并挂载 112BPM 律动底乐。
import path from 'node:path';
import {writeFile} from 'node:fs/promises';
import {loadEpisode,planSfx,peakOf,SFX_CATS,json} from './episode-lib.mjs';
const [dir,...flags]=process.argv.slice(2);
if(!dir){console.error('用法：node scripts/sfx-plan.mjs "episodes/期名" [--dry]');process.exit(1);}
const base=path.resolve(dir),plan=await json(path.join(base,'shotPlan.json')),registry=await json(path.join(base,'assets/index.json'));
const ep=await loadEpisode(base).catch(()=>null);
const resolve=file=>ep?.assetPaths.get(file)||path.join(base,'public',file);
const cache=new Map(),peak=file=>{if(!cache.has(file))cache.set(file,peakOf(resolve(file)));return cache.get(file);};
const sfx=planSfx(plan,registry,peak);
if(!sfx.length){console.error('没有可用音效：先运行 npm run sfx:fetch -- "episodes/期名" 生成本期音效与律动配乐');process.exit(1);}
for(const s of sfx)console.log(`${s.hit.toFixed(2)}s  ${SFX_CATS[s.kind].zh.padEnd(8,'　')} ${s.label}  起播${s.at.toFixed(2)}s 音量${s.volume}`);
if(flags.includes('--dry'))process.exit(0);
plan.sfx=sfx.map(({at,file,volume,kind,event,label})=>({at,file,volume,kind,event,label}));
if(!plan.music){
  const bgm=(registry.assets||[]).find(a=>(a.tags||[]).includes('bgm')&&a.file);
  if(bgm){
    plan.music={file:bgm.file,volume:0.56};
    console.log(`已自动挂载律动配乐 → ${bgm.file} (volume: 0.56)`);
  }
}
await writeFile(path.join(base,'shotPlan.json'),JSON.stringify(plan,null,1)+'\n');
console.log(`已写入 ${sfx.length} 条音效 → shotPlan.json（plan.sfx）`);
