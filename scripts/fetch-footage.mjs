#!/usr/bin/env node
// 按关键词找免费可商用实景并下载到本期（不进模板）。来源：Pexels（PEXELS_API_KEY 有则用接口检索；无 key 时用网页搜索找到 id 后 --pexels <id>）、
// Pixabay（PIXABAY_KEY）、Wikimedia Commons（无需 key，CC 授权需署名）。
// 视频裁成 8 秒、无声、长边 1920、本期帧率；同时导出代表图（节点必须带图）与 6 格审核拼图 review/<id>.jpg。
// 审核：看过审核拼图与原片全分辨率后再加 --reviewed（确认无外国人、无人民币、无国旗国徽、无宗教建筑、画面无文字）；否则 review 记为 null，check:episode 会拦下。
// 用法：
//   列候选：node scripts/fetch-footage.mjs <单期> --query "china city traffic aerial night" [--type video|photo]
//   下载并放进槽位：node scripts/fetch-footage.mjs <单期> --pexels 15659837 --type video --id commute --target "scenes[1].items[0]" \
//       [--crop w:h:x:y 裁掉带字或不合规的区域] --reason "高架车流|夜间通行|城市立交|通勤节奏" [--start 2] [--reviewed]
import {parseArgs} from 'node:util';
import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile,stat} from 'node:fs/promises';
import path from 'node:path';
const {values:o,positionals}=parseArgs({allowPositionals:true,options:{query:{type:'string'},type:{type:'string',default:'video'},pexels:{type:'string'},pixabay:{type:'string'},url:{type:'string'},id:{type:'string'},target:{type:'string'},reason:{type:'string'},start:{type:'string',default:'0'},crop:{type:'string'},reviewed:{type:'boolean',default:false},license:{type:'string'},source:{type:'string'}}});
const dir=path.resolve(positionals[0]||'.');
const UA='Mozilla/5.0 (koubo-footage)';
const getJson=async(url,headers={})=>{const r=await fetch(url,{headers:{'User-Agent':UA,...headers},signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error(`请求失败 ${r.status}: ${url}`);return r.json();};
if(o.query&&!o.pexels&&!o.pixabay&&!o.url){
  const video=o.type==='video',q=encodeURIComponent(o.query);
  if(process.env.PEXELS_API_KEY){
    const d=await getJson(`https://api.pexels.com/${video?'videos/':'v1/'}search?query=${q}&per_page=12&orientation=landscape`,{Authorization:process.env.PEXELS_API_KEY});
    for(const x of (video?d.videos:d.photos)||[])console.log(`pexels ${x.id}  ${x.width}x${x.height}${video?`  ${x.duration}s`:''}  ${x.url}`);
  }else if(process.env.PIXABAY_KEY){
    const d=await getJson(`https://pixabay.com/api/${video?'videos/':''}?key=${process.env.PIXABAY_KEY}&q=${q}&per_page=12&safesearch=true`);
    for(const x of d.hits||[])console.log(`pixabay ${x.id}  ${video?`${x.duration}s  ${x.videos?.large?.url||''}`:x.largeImageURL}  ${x.pageURL}`);
  }else{
    const d=await getJson(`https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=12&gsrsearch=${encodeURIComponent(o.query+(video?' filetype:video':' filetype:bitmap'))}&prop=imageinfo&iiprop=url|size|extmetadata`);
    for(const p of Object.values(d.query?.pages||{})){const i=p.imageinfo[0];console.log(`commons ${i.width}x${i.height}  ${i.extmetadata?.LicenseShortName?.value||''}  ${i.url}`);}
    console.log('没有 PEXELS_API_KEY / PIXABAY_KEY：也可以用网页搜索「pexels video <检索词>」找到 id，再用 --pexels <id> 下载。');
  }
  process.exit(0);
}
if(!o.id)throw Error('请用 --id 给素材起名（英文/拼音）');
const video=o.type==='video',plan=JSON.parse(await readFile(path.join(dir,'shotPlan.json'),'utf8')),fps=plan.meta.fps;
const id=String(o.pexels||'').match(/(\d+)\/?$/)?.[1];
const url=o.url||(o.pexels?(video?`https://www.pexels.com/download/video/${id}/`:`https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&w=2400`):null)
  ||(o.pixabay?await (async()=>{const d=(await getJson(`https://pixabay.com/api/${video?'videos/':''}?key=${process.env.PIXABAY_KEY}&id=${o.pixabay}`)).hits[0];return video?d.videos.large.url:d.largeImageURL;})():null);
if(!url)throw Error('需要 --pexels / --pixabay / --url 之一');
for(const d of ['raw','review','public/img','public/video'])await mkdir(path.join(dir,d),{recursive:true});
const raw=path.join(dir,'raw',`${o.id}${video?'.mp4':'.jpg'}`);
try{await stat(raw);}catch{const r=await fetch(url,{headers:{'User-Agent':UA},signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error(`素材下载失败 ${r.status}`);await writeFile(raw,Buffer.from(await r.arrayBuffer()));}
const img=`img/${o.id}.jpg`,vid=video?`video/${o.id}.mp4`:undefined;
if(video){
  execFileSync('ffmpeg',['-v','error','-y','-ss',o.start,'-i',raw,'-t','8','-an','-vf',`${o.crop?`crop=${o.crop},`:''}scale='if(gt(iw,ih),min(1920,iw),-2)':'if(gt(iw,ih),-2,min(1920,ih))',fps=${fps}`,'-c:v','libx264','-crf','20','-preset','medium','-pix_fmt','yuv420p','-movflags','+faststart',path.join(dir,'public',vid)]);
  execFileSync('ffmpeg',['-v','error','-y','-ss','1','-i',path.join(dir,'public',vid),'-frames:v','1','-q:v','3',path.join(dir,'public',img)]);
  execFileSync('ffmpeg',['-v','error','-y','-i',path.join(dir,'public',vid),'-vf','fps=6/8,scale=480:-2,tile=3x2','-frames:v','1',path.join(dir,'review',`${o.id}.jpg`)]);
}else{
  execFileSync('ffmpeg',['-v','error','-y','-i',raw,'-vf',`${o.crop?`crop=${o.crop},`:''}scale='min(2400,iw)':-2`,'-q:v','3',path.join(dir,'public',img)]);
  execFileSync('ffmpeg',['-v','error','-y','-i',path.join(dir,'public',img),'-vf','scale=960:-2','-q:v','4',path.join(dir,'review',`${o.id}.jpg`)]);
}
const regFile=path.join(dir,'assets/index.json'),reg=JSON.parse(await readFile(regFile,'utf8'));
const flag=o.reviewed?false:null,provider=o.pexels?'Pexels':o.pixabay?'Pixabay':'网络';
const entry={id:o.id,type:video?'video':'image',file:img,...(vid?{videoFile:vid}:{}),tags:[o.query||''].filter(Boolean),source:o.source||`${provider} ${o.pexels||o.pixabay||o.url}`,
  license:o.license||(o.pexels?'Pexels License（免费可商用，无需署名）':o.pixabay?'Pixabay Content License（免费可商用）':'请填写授权（CC 类需署名）'),nature:'授权图库',
  review:{foreigners:flag,rmb:flag,flags:flag,religious:flag,textInImage:flag}};
reg.assets=[...reg.assets.filter(a=>a.id!==o.id),entry];await writeFile(regFile,JSON.stringify(reg,null,1));
if(o.target){
  if(o.target==='background')plan.background=img;
  else{
    const m=o.target.match(/^scenes\[(\d+)\](?:\.(items|slides)\[(\d+)\])?$/);if(!m)throw Error('--target 形如 background、scenes[2]、scenes[1].items[0] 或 scenes[4].slides[0]');
    const sc=plan.scenes[+m[1]];let node;
    if(m[2]){const arr=sc[m[2]]||(sc[m[2]]=[]);while(arr.length<=+m[3])arr.push({});node=arr[+m[3]];}else node=sc;
    const [object,action,environment,mood]=(o.reason||'').split('|');
    if(!mood)throw Error('放进镜头需要 --reason "主体|动作|环境|情绪"（四项语义匹配说明）');
    Object.assign(node,{assetId:o.id,image:img,matchReason:{object,action,environment,mood}});
    if(vid)Object.assign(node,{video:vid,videoStart:0});else{delete node.video;delete node.videoStart;}
  }
  await writeFile(path.join(dir,'shotPlan.json'),JSON.stringify(plan,null,1));
}
console.log(`✓ ${o.id} → public/${vid||img}${o.target?`（已放进 ${o.target}）`:''}；审核拼图 review/${o.id}.jpg${o.reviewed?'':'，看过后加 --reviewed 重跑以写入审核标记'}`);
