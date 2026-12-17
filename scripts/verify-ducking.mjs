#!/usr/bin/env node
// 人声压低验收（只做测试，不进成片）：用一段测试人声（--voice 指定，或用 ffmpeg 自带 flite 合成），
// 与本期 plan.sfx 走 rules.mjs 的同一个混音图 duckGraph，逐条音效对比「有人声时音效实际能量」与人声能量。
// 用法：node scripts/verify-ducking.mjs "单期目录" [--from 8.4 --to 12.4] [--voice 测试人声.wav] [--json 输出.json]
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {execFileSync} from 'node:child_process';import {parseArgs} from 'node:util';
import {DUCK,duckGraph} from '../templates/renderer/rules.mjs';
import {peakOf} from './episode-lib.mjs';
const {values,positionals}=parseArgs({allowPositionals:true,options:{from:{type:'string'},to:{type:'string'},voice:{type:'string'},json:{type:'string'}}});
const base=path.resolve(positionals[0]||'.');const plan=JSON.parse(fs.readFileSync(path.join(base,'shotPlan.json'),'utf8'));
const from=+(values.from??0),to=+(values.to??plan.meta?.duration??10),dur=to-from,SR=48000;
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'duck-'));
let voice=values.voice;
if(!voice){voice=path.join(tmp,'tts.wav');
  const text='Buying a home is about living not betting on prices. Check the commute the amenities and the property management before you decide. ';
  execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i',`flite=text='${text.repeat(Math.ceil(dur/8))}':voice=slt`,'-ar',String(SR),'-ac','1',voice]);}
// 测试人声统一到口播常见平均响度 -20dB，从片段开头连续说话
const vnorm=path.join(tmp,'voice.wav');
const mean=+execFileSync('bash',['-c',`ffmpeg -hide_banner -nostats -i "${voice}" -af volumedetect -f null - 2>&1 | grep mean_volume`]).toString().match(/(-?[\d.]+) dB/)[1];
execFileSync('ffmpeg',['-v','error','-y','-i',voice,'-af',`volume=${(-20-mean).toFixed(2)}dB,apad,atrim=duration=${dur}`,'-ar',String(SR),'-ac','1',vnorm]);
const reg=JSON.parse(fs.readFileSync(path.join(base,'assets/index.json'),'utf8'));
const fileOf=f=>path.join(base,'public',f);
const effects=(plan.sfx||[]).filter(e=>e.at>=from&&e.at<to);
if(!effects.length){console.log('本段没有音效');process.exit(0);}
function run(withVoice,withFx=true){
  const files=[...new Set(effects.map(e=>e.file))],args=['-v','error','-y','-i',vnorm];
  for(const f of files)args.push('-i',fileOf(f));
  const fl=[`[0:a]aformat=sample_rates=${SR}:channel_layouts=mono,volume=${withVoice?1:0},asplit=2[voice][vref]`],fx=[];
  effects.forEach((e,i)=>{fl.push(`[${files.indexOf(e.file)+1}:a]aformat=sample_rates=${SR}:channel_layouts=mono,volume=${withFx?e.volume:0},adelay=${Math.round((e.at-from)*1000)}:all=1[e${i}]`);fx.push(`[e${i}]`);});
  fl.push(...duckGraph(fx,dur));
  const tag=`${withVoice?1:0}${withFx?1:0}`,out=path.join(tmp,`mix${tag}.f32`),ref=path.join(tmp,`ref${tag}.f32`);
  execFileSync('ffmpeg',[...args,'-filter_complex',fl.join(';'),'-map','[aout]','-f','f32le','-ac','1','-ar',String(SR),out,'-map','[vref]','-f','f32le','-ac','1','-ar',String(SR),ref]);
  const rd=f=>{const b=fs.readFileSync(f);return new Float32Array(b.buffer,b.byteOffset,b.length/4);};
  return {mix:rd(out),ref:rd(ref)};
}
// A=人声+音效（真实混音图），C=只有人声走同一混音图（含限幅器延迟），A−C 即人声段内音效的真实残留；B=没有人声时的音效
const A=run(true),B=run(false),C=run(true,false);
const rms=(x,a,b)=>{let s=0,n=0;for(let i=Math.max(0,a);i<Math.min(x.length,b);i++){s+=x[i]*x[i];n++;}return Math.sqrt(s/Math.max(1,n));};
const db=v=>20*Math.log10(Math.max(v,1e-9));
const rows=effects.map(e=>{
  const hit=e.at+peakOf(fileOf(e.file))-from,a=Math.round((hit-.15)*SR),b=Math.round((hit+.25)*SR);
  const fxd=new Float32Array(b-a);for(let i=0;i<fxd.length;i++)fxd[i]=(A.mix[a+i]||0)-(C.mix[a+i]||0);
  const v=rms(A.ref,a,b),s=rms(fxd,0,fxd.length),s0=rms(B.mix,a,b);
  return {label:e.label||e.kind,hit:+(hit+from).toFixed(2),voiceDb:+db(v).toFixed(1),sfxDuckedDb:+db(s).toFixed(1),sfxAloneDb:+db(s0).toFixed(1),duckDb:+(db(s0)-db(s)).toFixed(1),marginDb:+(db(v)-db(s)).toFixed(1)};
});
const voiced=rows.filter(r=>r.voiceDb>-40),fail=voiced.filter(r=>r.marginDb<DUCK.minMarginDb);
console.table(rows);
console.log(fail.length?`✗ ${fail.length} 条音效在人声段内与人声差距不足 ${DUCK.minMarginDb}dB`:`✓ 人声段内 ${voiced.length} 条音效均比人声低 ≥${DUCK.minMarginDb}dB（最小 ${Math.min(...voiced.map(r=>r.marginDb))}dB），平均被压低 ${(voiced.reduce((s,r)=>s+r.duckDb,0)/Math.max(1,voiced.length)).toFixed(1)}dB`);
if(values.json)fs.writeFileSync(values.json,JSON.stringify({from,to,DUCK,rows,},null,1));
fs.rmSync(tmp,{recursive:true,force:true});
process.exitCode=fail.length?1:0;
