#!/usr/bin/env node
// 每期音效与 112BPM 律动配乐生成工具：node scripts/fetch-sfx.mjs "episodes/期名" [--cats boom,shutter,whoosh,...] [--synth|--freesound] [--no-bgm] [--force]
// 4.0 默认在 cinema 模式下使用内置广播级高瞬态纯 Node 合成引擎（scripts/studio-audio-synth.mjs），零外网依赖、100% 跨平台复刻抓耳音效 + 112BPM 律动 BGM；
// 如需从 Freesound 检索 CC0 实录可传 --freesound（检索失败时自动回退至广播级合成引擎）。
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {SFX_CATS} from './episode-lib.mjs';
import {synthStudioSfx,synthGrooveBgm} from './studio-audio-synth.mjs';

const args=process.argv.slice(2),dir=args.find(a=>!a.startsWith('--'));
const opt=k=>{const i=args.indexOf(k);return i>=0?args[i+1]:undefined;};
if(!dir){console.error('用法：node scripts/fetch-sfx.mjs "episodes/期名" [--cats a,b] [--synth|--freesound] [--no-bgm] [--force]');process.exit(1);}
const base=path.resolve(dir),regFile=path.join(base,'assets/index.json'),reg=JSON.parse(fs.readFileSync(regFile,'utf8'));
const local=JSON.parse(fs.readFileSync(path.join(base,'inputs.local.json'),'utf8')),voiceFile=path.resolve(base,local.source);
const plan=fs.existsSync(path.join(base,'shotPlan.json'))?JSON.parse(fs.readFileSync(path.join(base,'shotPlan.json'),'utf8')):{};
const cats=(opt('--cats')||Object.keys(SFX_CATS).join(',')).split(',').filter(c=>SFX_CATS[c]);
const out=path.join(base,'public/audio'),raw=path.join(base,'raw/sfx');for(const d of [out,raw])fs.mkdirSync(d,{recursive:true});

// cinema 风格默认优先广播级高瞬态本地合成包（确保 Codex/WorkBuddy/离线环境复刻一致且抓耳），传 --freesound 才联网检索
const preferStudio=args.includes('--synth')||args.includes('--studio')||(!args.includes('--freesound')&&(plan.meta?.style==='cinema'||(plan.meta?.aspect||'9:16')==='9:16'));

const ffStderr=ffArgs=>{
  const r=spawnSync('ffmpeg',ffArgs,{encoding:'utf8',maxBuffer:1<<24});
  return `${r.stdout||''}\n${r.stderr||''}`;
};
const rmsPeak=f=>{
  const text=ffStderr(['-hide_banner','-nostats','-i',f,'-af','astats=length=0.4:metadata=0,aformat=channel_layouts=mono','-f','null','-']);
  const hits=[...text.matchAll(/RMS peak dB:\s*(-?[\d.]+)/g)];
  return hits.length?+hits.at(-1)[1]:NaN;
};
const voiceOut=ffStderr(['-hide_banner','-nostats','-i',voiceFile,'-vn','-af','volumedetect','-f','null','-']);
const voiceMatch=voiceOut.match(/mean_volume:\s*(-?[\d.]+)\s*dB/);
const voiceRms=voiceMatch?+voiceMatch[1]:-20;
const target=voiceRms>-45?voiceRms:-20;
const dur=f=>+execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',f]).toString();

async function search(q){
  const html=await (await fetch(`https://freesound.org/search/?q=${encodeURIComponent(q)}&f=license%3A%22Creative+Commons+0%22&s=Downloads+%28most+first%29`,{headers:{'User-Agent':'Mozilla/5.0'},signal:AbortSignal.timeout(20000)})).text();
  const ids=[...new Set([...html.matchAll(/\/people\/([^/"]+)\/sounds\/(\d+)\//g)].map(m=>`${m[1]}|${m[2]}`))];
  return [...html.matchAll(/data-mp3="(https:\/\/cdn\.freesound\.org\/previews\/\d+\/(\d+)_\d+-lq\.mp3)"[\s\S]{0,400}?data-duration="([\d.]+)"/g)]
    .map(m=>({id:m[2],url:m[1].replace('-lq.mp3','-hq.mp3'),dur:+m[3],user:decodeURIComponent((ids.find(x=>x.endsWith('|'+m[2]))??'?|').split('|')[0])}));
}

const manifest=[];
for(const c of cats){
  const cat=SFX_CATS[c],file=`audio/sfx_${c}.wav`,dest=path.join(out,`sfx_${c}.wav`);
  const have=reg.assets.find(a=>(a.tags||[]).includes(`sfx:${c}`));
  const prev=path.join(raw,`_${c}.wav`);
  if(have&&args.includes('--renorm')&&fs.existsSync(prev)){
    execFileSync('ffmpeg',['-v','error','-y','-i',prev,'-af',`volume=${Math.min(30,target-rmsPeak(prev)).toFixed(2)}dB,alimiter=limit=0.89`,path.join(base,'public',have.file)]);
    console.log(`· ${c} 已重新归一：${have.source}`);manifest.push(have);continue;
  }
  if(have&&fs.existsSync(path.join(base,'public',have.file))&&!args.includes('--force')){
    console.log(`· ${c} 已有：${have.source}`);manifest.push(have);continue;
  }
  let pick;
  if(!preferStudio)try{
    for(const q of cat.queries){
      for(const r of (await search(q)).slice(0,8)){
        if(manifest.some(m=>m.freesoundId===+r.id)||r.dur<cat.dur[0]||r.dur>cat.dur[1]*2.5)continue;
        const tmp=path.join(raw,`${c}_${r.id}.mp3`);
        try{
          const resp=await fetch(r.url,{headers:{'User-Agent':'Mozilla/5.0'},signal:AbortSignal.timeout(30000)});
          if(!resp.ok)continue;
          fs.writeFileSync(tmp,Buffer.from(await resp.arrayBuffer()));
        }catch{continue;}
        pick={freesoundId:+r.id,author:r.user,url:`https://freesound.org/people/${encodeURIComponent(r.user)}/sounds/${r.id}/`,query:q,src:tmp,origDur:+dur(tmp).toFixed(2)};break;
      }
      if(pick)break;
    }
  }catch(e){console.warn(`! ${c} 在线检索失败（${e.message}），改用 4.0 广播级高瞬态合成`);}

  if(pick){
    const tmpw=path.join(raw,`_${c}.wav`);
    const lim=Math.min(cat.dur[1],pick.origDur);
    execFileSync('ffmpeg',['-v','error','-y','-i',pick.src,'-af',`silenceremove=start_periods=1:start_threshold=-50dB,atrim=0:${lim.toFixed(3)},afade=t=out:st=${Math.max(0,lim-.15).toFixed(3)}:d=0.15`,'-ar','48000','-ac','2',tmpw]);
    const peakDb=rmsPeak(tmpw);
    if(Number.isFinite(peakDb)&&peakDb>=-60){
      const gain=Math.min(30,target-peakDb);
      execFileSync('ffmpeg',['-v','error','-y','-i',tmpw,'-af',`volume=${gain.toFixed(2)}dB,alimiter=limit=0.92`,dest]);
    }else{
      pick=null;
      synthStudioSfx(c,dest);
    }
  }else{
    synthStudioSfx(c,dest);
  }
  const asset=pick
    ?{id:`sfx-${c}`,type:'audio',file,tags:[`sfx:${c}`],source:`Freesound #${pick.freesoundId}（${pick.author}）${pick.url}`,license:'CC0 1.0',nature:'CC0 音效（每期现搜）',freesoundId:pick.freesoundId,query:pick.query}
    :{id:`sfx-${c}`,type:'audio',file,tags:[`sfx:${c}`],source:'4.0 广播级高瞬态合成（自制）',license:'CC0 1.0（自制合成，放弃权利）',nature:'自制音效'};
  reg.assets=reg.assets.filter(a=>a.id!==asset.id&&a.file!==file);reg.assets.push(asset);manifest.push(asset);
  console.log(`✓ ${c}（${cat.zh}）← ${asset.source}  ${asset.license}`);
}

// 默认同步生成 112 BPM 律动配乐（除非显式 --no-bgm）
if(!args.includes('--no-bgm')){
  const bgmFile='audio/bgm_finance_groove.wav',bgmDest=path.join(out,'bgm_finance_groove.wav');
  const haveBgm=reg.assets.find(a=>(a.tags||[]).includes('bgm')&&fs.existsSync(path.join(base,'public',a.file)));
  if(!haveBgm||args.includes('--force')){
    synthGrooveBgm(bgmDest);
    const bgmAsset={id:'bgm_groove',type:'audio',file:bgmFile,tags:['bgm','finance','groove'],source:'4.0 本地 112BPM 财经律动合成（自制）',license:'CC0 1.0（自制合成，放弃权利）',nature:'自制配乐'};
    reg.assets=reg.assets.filter(a=>a.id!==bgmAsset.id&&a.file!==bgmFile);
    reg.assets.push(bgmAsset);
    console.log(`✓ bgm（112BPM 律动配乐）← ${bgmAsset.source}`);
  }else{
    console.log(`· bgm 已有：${haveBgm.file}`);
  }
}

fs.writeFileSync(regFile,JSON.stringify(reg,null,1));
fs.writeFileSync(path.join(base,'assets/音效来源.md'),`# 本期音效与配乐来源\n\n全部使用 CC0 1.0 授权或内置 4.0 广播级高瞬态自制合成引擎，人声平均响度 ${voiceRms} dB，渲染时由侧链动态避让保持人声绝对清晰。\n\n| 类别 | 用途 | 文件 | 来源 | 授权 |\n|---|---|---|---|---|\n${manifest.map(a=>{const c=a.tags.find(t=>t.startsWith('sfx:')).slice(4);return `| ${c} | ${SFX_CATS[c]?.zh||''} | ${a.file} | ${a.source} | ${a.license} |`;}).join('\n')}\n`);
console.log(`→ ${regFile}\n→ assets/音效来源.md`);
