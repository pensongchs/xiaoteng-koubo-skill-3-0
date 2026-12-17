#!/usr/bin/env node
// 实景槽位规划：读本期 shotPlan.json，给每个镜头列出应放实景的位置（全屏实景插段、卡片内实景视频、素材带、配图区、对照卡、铺底），
// 并按台词关键词生成检索词。输出 footage-slots.json，供 fetch-footage.mjs 逐槽下载。素材每期现找，不进模板。
// 用法：node scripts/footage-slots.mjs <单期目录>
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {footageStats,root} from './episode-lib.mjs';
const QUERIES=[
  [/实地|小区|地段|片区|板块/,'chinese residential complex aerial drone'],
  [/通勤|地铁|交通|高架|上班|分钟/,'china city traffic aerial night'],[/配套|公园|绿化|散步|生活圈/,'chinese residential park walkway'],
  [/物业|电梯|楼道|大堂/,'elevator lobby residential building'],[/住|居住|装修|户型|客厅|家/,'modern apartment living room interior'],
  [/学校|学区|上学/,'school campus building china'],[/医院|医疗/,'hospital building exterior china'],[/商场|超市|买菜/,'shopping mall interior china'],[/首付|房价|贷款|预算|买房|涨|跌/,'residential high rise buildings china aerial'],
];
export const queryFor=text=>QUERIES.find(([re])=>re.test(text||''))?.[1]||'chinese city skyline dusk residential';
export function slotsFor(plan, {defaultCity}={}){
  const city=[plan.meta?.city,defaultCity].find(value=>typeof value==='string'&&value.trim())?.trim();
  const withCity=terms=>city ? `${city} ${terms.replace(/\b(?:chinese|china)\s+/gi,'')}` : terms;
  const slots=plan.meta?.editorial==='guided'?[]:[{target:'background',slot:'铺底实景（虚化压暗暖调）',type:'photo',query:'chinese city residential skyline dusk',filled:!!plan.background}];
  for(const [i,s] of (plan.scenes||[]).entries()){
    const at=`scenes[${i}]`,q=queryFor([s.title,s.sourceText,...(s.items||[]).map(x=>x.sourceText)].join(' '));
    if(s.visual==='footage'){const subject=s.matchReason?.object||[s.title,s.sourceText].filter(Boolean).join(' ');slots.push({target:at,slot:'台词对应的动态实拍',type:'video',query:withCity(subject),filled:!!s.video});continue;}
    if(s.visual==='card-stream'){
      (s.items||[]).forEach((x,k)=>slots.push({target:`${at}.items[${k}]`,slot:'场景图片卡片流素材（实拍图/视频或生成示意）',type:x.video?'video':'photo',query:withCity(queryFor((x.text||'')+(x.sourceText||s.sourceText))),filled:!!(x.image||x.video)}));
      (s.slides||[]).forEach((x,k)=>slots.push({target:`${at}.slides[${k}]`,slot:'场景图片卡片流补充图',type:x.video?'video':'photo',query:withCity(queryFor((x.text||'')+(x.sourceText||s.sourceText))),filled:!!(x.image||x.video)}));
      continue;
    }
    if(s.visual==='board'&&s.image){slots.push({target:at,slot:'全屏讲解画布柔焦场景底图',type:'photo',query:q,filled:!!s.image});continue;}
    if(s.visual==='device'){slots.push({target:at,slot:'设备界面里的生成小图',type:'photo',query:s.sourceText,filled:!!s.image});continue;}
    if(s.visual)continue;
    if(s.overlay){slots.push({target:at,slot:'真人全屏（不配实景，保持人脸）',type:'none',query:'',filled:true});continue;}
    if(s.kind==='cards'){(s.items||[]).forEach((x,k)=>slots.push({target:`${at}.items[${k}]`,slot:'轮播/大卡实景视频',type:'video',query:withCity(queryFor(x.text+x.sourceText)),filled:!!(x.video||x.image)}));(s.slides||[]).forEach((x,k)=>slots.push({target:`${at}.slides[${k}]`,slot:'轮播补充实景图',type:'photo',query:queryFor(x.text||s.sourceText),filled:!!x.image}));}
    else if(s.kind==='band'){slots.push({target:at,slot:'隧道/轮播主实景视频',type:'video',query:withCity(q),filled:!!s.video});(s.slides?.length?s.slides:[{},{},{}]).forEach((x,k)=>slots.push({target:`${at}.slides[${k}]`,slot:'轮播补充实景图（3–5张，透视卡片）',type:'photo',query:queryFor(x.text||s.sourceText),filled:!!(x.image||x.video)}));}
    else if(s.kind==='focus')slots.push({target:at,slot:'媒体大卡内实景视频',type:'video',query:withCity(q),filled:!!(s.video||s.image)});
    else if(s.kind==='type')slots.push({target:at,slot:'数据大卡内主实景（视频优先）',type:'video',query:withCity(q),filled:!!(s.image||s.video)});
    else if(s.kind==='compare')(s.items||[]).forEach((x,k)=>slots.push({target:`${at}.items[${k}]`,slot:k?'对照新观点卡内实景':'对照旧观点卡内实景（去色）',type:'photo',query:queryFor(x.text+x.sourceText),filled:!!x.image}));
    else slots.push({target:at,slot:'贴纸镜头可配画中画实景',type:'photo',query:q,filled:!!s.image});
  }
  return slots;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const dir=path.resolve(process.argv[2]||'.');
  const plan=JSON.parse(await readFile(path.join(dir,'shotPlan.json'),'utf8'));
  const preference=await readFile(path.join(root,'preferences.local.json'),'utf8').catch(error=>{if(error.code==='ENOENT')return '{}';throw error;});
  const slots=slotsFor(plan,{defaultCity:JSON.parse(preference).city}),st=footageStats(plan);
  await writeFile(path.join(dir,'footage-slots.json'),JSON.stringify(slots,null,1));
  for(const s of slots)console.log(`${s.filled?'✓':'○'} ${s.target.padEnd(18)} ${s.slot}${s.query?`  检索：${s.query}`:''}`);
  console.log(`有配图或视频的镜头 ${st.realScenes}/${st.scenes}，时长占比 ${Math.round(st.realRatio*100)}%，实拍视频槽位 ${st.videos} 段，铺底图片${st.background?'已配':'未配'}。`);
  console.log('下载：node scripts/fetch-footage.mjs <单期目录> --target <槽位> --query "<检索词>"（列候选）或 --pexels <id> / --url <直链>');
}
