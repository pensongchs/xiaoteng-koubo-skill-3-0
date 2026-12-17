import {readFile, stat} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {GEOM,GAP,INNER_GAP,DUR,MAX_SLIDES,TONES,planTiming,sceneLayout,toneShares,motionEvents,samplePresenter,overlaps as boxHit,windowClass,carouselMinGap,QUOTE,CAROUSEL_FADE_MIN,COUNT,countWindow,countText,isCounted,textWidth,titleSize,accentSize,isTone,echoIssues,OPENING_FULL_SECONDS,GUIDED_VISUALS,GUIDED_ANCHORS,BOARD_THEMES,BOARD_LAYOUTS,CHART_KINDS,PIP_KINDS,FOOTAGE_CAMERAS,guidedRhythmReport} from '../templates/renderer/rules.mjs';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const json = async file => JSON.parse(await readFile(file, 'utf8'));
export function probe(file) {
  return JSON.parse(execFileSync('ffprobe', ['-v','error','-show_streams','-show_format','-of','json',file], {encoding:'utf8'}));
}
export function mediaInfo(file) {
  const data=probe(file), video=data.streams.find(s=>s.codec_type==='video');
  if(!video)throw Error('原片中没有视频流');
  const [a,b]=String(video.avg_frame_rate || video.r_frame_rate).split('/').map(Number);
  const fps=a/b;
  const duration=Number(video.duration || data.format.duration);
  if(!(fps>0&&fps<=120&&duration>0))throw Error('无法确认原片帧率或时长');
  return {fps,duration,...orientationOf(video),hasAudio:data.streams.some(s=>s.codec_type==='audio')};
}
export function parseSrt(text) {
  const time=s=>{const [h,m,sec]=s.replace(',', '.').split(':').map(Number);return h*3600+m*60+sec;};
  const captions=[];
  for(const block of text.replace(/^\uFEFF/,'').replace(/\r/g,'').trim().split(/\n\s*\n/)) {
    const lines=block.split('\n'), i=lines.findIndex(s=>s.includes('-->'));
    if(i<0)continue;
    const match=lines[i].match(/(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})/);
    if(!match)throw Error('字幕时间码格式不正确');
    captions.push({start:time(match[1]),end:time(match[2]),text:lines.slice(i+1).join('').replace(/<[^>]*>/g,'').trim()});
  }
  if(!captions.length)throw Error('没有读取到 SRT 字幕');
  return captions;
}
// 画幅：9:16 竖屏 1080×1920 或 16:9 横屏 1920×1080。未指定时按原片显示方向：竖片竖屏、横片横屏。
export const ASPECTS={'9:16':[1080,1920],'16:9':[1920,1080]};
// 显示方向：手机竖拍常以横向编码 + 旋转标记（tags.rotate 或 displaymatrix 的 rotation，可能为 ±90/270），按显示方向计算宽高。
export function orientationOf(video){
  const raw=Number(video.tags?.rotate ?? video.side_data_list?.find(s=>s.rotation!==undefined)?.rotation ?? 0);
  const rotation=((Math.round(raw)%360)+360)%360,swap=rotation===90||rotation===270;
  const [width,height]=swap?[video.height,video.width]:[video.width,video.height];
  return {width,height,rotation,orientation:width>height?'landscape':height>width?'portrait':'square'};
}
// 画幅自动适配：宽>高 → 16:9 横屏；高>宽 → 9:16 竖屏；长短边比 < NEAR_SQUARE 视为接近正方形，必须由用户确认（--aspect 指定）。
export const NEAR_SQUARE=1.1;
export function chooseAspect(requested,info){
  if(requested&&requested!=='auto'){if(!ASPECTS[requested])throw Error('画幅只支持 9:16 或 16:9');return requested;}
  const ratio=Math.max(info.width,info.height)/Math.max(1,Math.min(info.width,info.height));
  if(ratio<NEAR_SQUARE){const e=Error(`原片显示尺寸 ${info.width}×${info.height} 接近正方形，无法自动判断横竖屏；请向用户确认后用 --aspect 9:16 或 --aspect 16:9 指定`);e.code='ASPECT_CONFIRM';throw e;}
  return info.width>info.height?'16:9':'9:16';
}
// 画幅几何唯一来源：templates/renderer/rules.mjs（GEOM）。这里只做便于检查的摘要。
export const LAYOUT_CHECK=Object.fromEntries(Object.entries(GEOM).map(([k,g])=>[k,{W:g.W,H:g.H,faceBox:g.faceBox,overlayBox:g.overlayBox,maxChars:g.subtitle.maxChars,hero:g.hero,heading:[g.heading.x,g.heading.y,g.heading.w],dock:{circle:g.dock.circle.slice(0,4),rect:g.dock.rect.slice(0,4)},platform:g.platform,subtitle:[g.subtitle.x,g.subtitle.y,g.subtitle.width,g.subtitle.h]}]));
export const normalize=s=>String(s||'').replace(/[\p{P}\p{Z}\s]/gu,'').toLowerCase();
export function removeSilentCaptions(captions, intervals) {
  return captions.filter(c=>{
    const quiet=intervals.reduce((sum,[a,b])=>sum+Math.max(0,Math.min(b,c.end)-Math.max(a,c.start)),0);
    return c.end-c.start-quiet>=Math.min(.12,(c.end-c.start)*.3);
  });
}
export function logicalPath(file) {
  if(typeof file!=='string'||!file||file.includes('\\')||file.startsWith('/')||file.split('/').some(p=>p==='..'||p==='')||/^[a-z]+:/i.test(file))throw Error(`素材逻辑路径不合法：${file}`);
  return file;
}
export async function loadEpisode(directory) {
  const dir=path.resolve(directory), local=await json(path.join(dir,'inputs.local.json'));
  const plan=await json(path.join(dir,'shotPlan.json'));
  const registry=await json(path.join(dir,'assets/index.json'));
  const assetPaths=new Map();
  for(const [file,value] of Object.entries(local.assets||{}))assetPaths.set(logicalPath(file),path.resolve(dir,value));
  const files=new Set([plan.meta.font||'fonts/AlibabaPuHuiTi-Black.woff2', plan.background,plan.music?.file,...(plan.sfx||[]).map(s=>s.file),...(plan.scenes||[]).flatMap(s=>[s.image,s.video,s.bgImage,s.bgVideo,...(s.items||[]).flatMap(i=>[i.image,i.video]),...(s.slides||[]).flatMap(i=>[i.image,i.video])])].filter(Boolean));
  for(const file of files) {
    logicalPath(file);
    if(!assetPaths.has(file))assetPaths.set(file,path.join(dir,'public',file));
    if(!(await stat(assetPaths.get(file))).isFile())throw Error(`素材不可读：${file}`);
  }
  let matte=null;
  if(local.matte){const mp=path.resolve(dir,local.matte);try{if((await stat(mp)).isFile())matte=mp;}catch{}}
  return {dir,local,plan,registry,assetPaths,source:path.resolve(dir,local.source),matte};
}
export function validateEpisode(ep, info, transcript) {
  const {plan,registry}=ep, {fps,duration}=plan.meta;
  const fail=message=>{throw Error(message);};
  if(!Number.isFinite(fps)||fps<=0||!Number.isFinite(duration)||duration<=0)fail('方案缺少有效帧率和时长');
  if(Math.abs(duration-info.duration)>1/fps+.02)fail('方案时长必须与完整原片一致');
  if(Math.abs(fps-info.fps)>.01)fail('方案帧率必须沿用原片帧率');
  if(!info.hasAudio)fail('原片没有音轨，请提供含原声的口播视频');
  if(plan.meta.aspect!==undefined&&!ASPECTS[plan.meta.aspect])fail('meta.aspect 只支持 9:16 或 16:9');
  if(plan.meta.backdrop!==undefined&&!['auto','scene','texture','blur','gradient','image'].includes(plan.meta.backdrop))fail('meta.backdrop 只支持 auto、scene、texture、blur（旧值 gradient、image 仍可用）');
  if(plan.background&&!registry.assets.some(a=>a.file===plan.background))fail(`铺底实景未登记：${plan.background}`);
  if(!Array.isArray(plan.captions)||!plan.captions.length)fail('请先转写或导入真实时间码字幕');
  if(!normalize(transcript))fail('缺少完整口播文案');
  const body=normalize(transcript), quote=(text,label)=>{if(!text||!body.includes(normalize(text)))fail(`${label}无法回溯完整原文：${text||'空'}`);};
  const facts=(text,label)=>{if(!text)fail(`${label}为空`);for(const d of String(text).match(/\d+(?:\.\d+)?/g)||[])if(!body.includes(d))fail(`${label}「${text}」里的数字 ${d} 不在原文里，不能编造数据`);};
  let last=-1;
  for(const cue of plan.captions){if(!(cue.start>=last&&cue.end>cue.start&&cue.end<=duration+.05))fail('字幕越界或重叠');last=cue.end;quote(cue.text,'字幕');}
  const assets=new Map(registry.assets.map(a=>[a.id,a]));
  last=-1;
  for(const [i,s] of plan.scenes.entries()) {
    if(!(Number.isFinite(s.from)&&Number.isFinite(s.to)&&s.from>=last&&s.to>s.from&&s.to<=duration))fail(`镜头${i+1}越界或与上一镜头重叠`);
    last=s.to;
    if(!['type','cards','sticker','band','compare','focus'].includes(s.kind)||!PIP_KINDS.includes(s.pip))fail(`镜头${i+1}类型不支持`);
    quote(s.sourceText,'镜头原文');
    if(plan.meta.editorial==='guided'||s.visual){
      if(!GUIDED_VISUALS.includes(s.visual))fail(`镜头${i+1}要选用真人图解、轻量MG、组合动效、图片卡片流、财经图表、全屏解释画布或动态实拍`);
      if(s.anchor!==undefined&&!GUIDED_ANCHORS.includes(s.anchor))fail(`镜头${i+1}锚点「${s.anchor}」不支持`);
      if(s.boardTheme!==undefined&&!BOARD_THEMES.includes(s.boardTheme))fail(`镜头${i+1}画布主题「${s.boardTheme}」不支持`);
      if(s.boardLayout!==undefined&&!BOARD_LAYOUTS.includes(s.boardLayout))fail(`镜头${i+1}画布布局「${s.boardLayout}」不支持`);
      if(s.chartKind!==undefined&&!CHART_KINDS.includes(s.chartKind))fail(`镜头${i+1}图表类型「${s.chartKind}」不支持`);
      const captions=plan.captions.filter(c=>c.start<s.to&&c.end>s.from);
      const localSpeech=normalize(captions.map(c=>c.text).join(''));
      if(!localSpeech.includes(normalize(s.sourceText)))fail(`镜头${i+1}引用的台词不在本镜字幕时间范围`);
      const isCinema=plan.meta.style==='cinema';
      if(s.visual==='footage'){
        if(s.overlay||(!isCinema&&s.pip==='hidden')||!s.video)fail(`镜头${i+1}只有采用动态 B-roll 才缩小人物，并保留可见小窗`);
        if(s.from<OPENING_FULL_SECONDS)fail('开场前5秒保持真人全屏');
        if(!FOOTAGE_CAMERAS.includes(s.camera))fail(`镜头${i+1}需明确运镜方式`);
      }else if(s.visual==='card-stream'){
        if(s.overlay||(!isCinema&&s.pip==='hidden'))fail(`镜头${i+1}图片卡片流需缩小人物并保留可见小窗`);
        if(s.from<OPENING_FULL_SECONDS)fail('开场前5秒保持真人全屏');
        const mediaCount=(s.items||[]).filter(x=>x.image||x.video).length+(s.slides||[]).filter(x=>x.image||x.video).length;
        if(mediaCount<2||mediaCount>MAX_SLIDES)fail(`镜头${i+1}的图片卡片流需要2至${MAX_SLIDES}张实景图片或视频`);
      }else if(s.visual==='board'||s.visual==='chart'){
        if(s.overlay||(!isCinema&&s.pip==='hidden'))fail(`镜头${i+1}${s.visual==='chart'?'财经图表':'全屏解释画布'}需缩小人物并保留可见小窗`);
        if(s.from<OPENING_FULL_SECONDS)fail('开场前5秒保持真人全屏');
      }else if((!s.overlay&&s.pip!=='cutout'&&!(isCinema&&s.pip==='hidden'))||s.video){
        fail(`镜头${i+1}信息图解保留真人全屏，动态实拍请使用 footage`);
      }
      const maxCues=s.visual==='card-stream'?MAX_SLIDES:['tags','ticker','combo','flow','board','chart'].includes(s.visual)?4:['footage','parallel','device','kinetic','callout','stat','stamp'].includes(s.visual)?2:3;
      if(!Array.isArray(s.items)||s.items.length<1||s.items.length>maxCues)fail(`镜头${i+1}的图解需要1至${maxCues}个台词节点`);
      if(s.visual==='merge'&&s.items.length!==3)fail(`镜头${i+1}的汇合图需要两路输入与一个汇合结果`);
      if(s.visual==='device'&&!s.image)fail(`镜头${i+1}的设备图解需要经过审核的屏幕素材`);
      if(s.placement)fail(`镜头${i+1}的图解使用模板安全区域，不能单独平移放大`);
    }
    if(s.placement&&!([s.placement.x,s.placement.y,s.placement.scale].every(Number.isFinite)&&s.placement.scale>=.5&&s.placement.scale<=1.2))fail('图文位置或缩放值不合法');
    if(s.presenter&&![s.presenter.x,s.presenter.y].every(Number.isFinite))fail('人物窗位置不合法');
    // 卡片文字可提炼或换说法，不要求逐字摘自原文；但其中的数字必须出现在原文里（不编造数据），出处由 sourceText 回溯。
    for(const key of ['title','accent'])if(s[key])facts(s[key],key);
    const maxItems=s.visual==='card-stream'?MAX_SLIDES:['tags','ticker','combo','flow','board','chart'].includes(s.visual)?4:3;
    if(!Array.isArray(s.items)||s.items.length>maxItems)fail(`每个镜头最多${maxItems}个子项`);
    if(s.kind==='compare'&&s.items.length!==2)fail('对照镜头需要两个子项');
    if(['band','focus'].includes(s.kind)&&!s.image)fail('素材镜头需要背景图；视频可另配一张代表图');
    if(s.kind==='cards'&&s.items.some(item=>!item.image))fail('实景卡片需要图片');
    for(const n of [s,...s.items,...(s.summary?[s.summary]:[])]) {
      if(n!==s){facts(n.text,'重点文字');quote(n.sourceText,'子项原文');if(!(Number.isFinite(n.at)&&n.at>=s.from&&n.at<s.to))fail('子项出场时间必须位于镜头内');}
      if(n.image||n.video) {
        const a=assets.get(n.assetId);
        if(!a||a.file!==n.image||(n.video&&a.videoFile!==n.video))fail(`素材登记与镜头引用不一致：${n.assetId}`);
        if(!a.source||!a.license||!a.nature)fail('素材登记需要来源、授权和性质（自摄/授权图库/生成示意）');
        if(!['object','action','environment','mood'].every(k=>n.matchReason?.[k]))fail('媒体节点需要四项语义匹配说明');
      }
    }
  }
  for(const s of plan.sfx||[])if(!(s.at>=0&&s.at<duration&&s.volume>=0&&s.volume<=1))fail('音效时间或音量不合法');
  if(plan.music&&!(plan.music.volume>=0&&plan.music.volume<=1))fail('背景音乐音量不合法');
}

// 音效峰值偏移：10ms RMS 包络、30ms 平滑后的最大值时刻（秒）。起播时间 + 峰值 应落在画面动作上。
export function peakOf(file) {
  const SR=8000,WIN=SR/100,SMOOTH=3;
  const buf=execFileSync('ffmpeg',['-v','error','-i',file,'-ac','1','-ar',String(SR),'-f','f32le','-'],{maxBuffer:1<<28});
  const x=new Float32Array(buf.buffer,buf.byteOffset,Math.floor(buf.length/4)),n=Math.floor(x.length/WIN),env=new Float64Array(n);
  for(let w=0;w<n;w++){let s=0;for(let k=w*WIN;k<(w+1)*WIN;k++)s+=x[k]*x[k];env[w]=Math.sqrt(s/WIN);}
  let best=-1,at=0;
  for(let w=0;w<n;w++){let s=0,c=0;for(let k=Math.max(0,w-SMOOTH+1);k<=Math.min(n-1,w+SMOOTH-1);k++){s+=env[k];c++;}if(s/c>best){best=s/c;at=w;}}
  return (at*WIN+WIN/2)/SR;
}
// 背景色调：把图片缩到 48×48 统计「偏蓝像素」占比（蓝通道明显高于红、绿且不太暗）。
export function blueRatio(file) {
  const buf=execFileSync('ffmpeg',['-v','error','-i',file,'-vf','scale=48:48','-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-'],{maxBuffer:1<<22});
  let blue=0;const n=buf.length/3;
  for(let i=0;i<buf.length;i+=3){const r=buf[i],g=buf[i+1],b=buf[i+2];if(b>r+28&&b>=g&&b>60)blue++;}
  return blue/n;
}
// 实景统计：实景镜头（本镜或子项带图片/视频）时长占比、视频槽位数、MG 组件数。规划阶段即可算出。
export function footageStats(plan) {
  const scenes=plan.scenes||[],total=Math.max(.001,(plan.meta?.duration)||scenes.reduce((s,x)=>Math.max(s,x.to),0));
  const real=scenes.filter(s=>!s.overlay&&(s.image||s.video||(s.items||[]).some(i=>i.image||i.video)));
  const videos=scenes.reduce((n,s)=>n+(s.video?1:0)+(s.items||[]).filter(i=>i.video).length,0);
  return {realScenes:real.length,scenes:scenes.length,realRatio:real.reduce((s,x)=>s+x.to-x.from,0)/total,videos,background:!!plan.background};
}

// ======== 规划阶段：版式碰撞（动画全程）、字号比例、人物窗规则、色彩多样性、音效对位 ========
const ZH_WIN={full:'全屏',circle:'圆窗',rect:'矩形窗',pill:'横幅窗',split:'分屏窗',cutout:'抠像',hidden:'隐藏'};
const fmt=t=>`${t.toFixed(2)}秒`;
// 碰撞：卡片之间、卡片与标题/画面文字、卡片与字幕区、文字与字幕区全部不得重叠，按入场/退场/接力推移/纵深缩放/轮播/人物窗缩放的完整动画包络计算，间距≥24px。
export function lintLayout(plan,T,errors,warnings){
  const g=T.g,sub=plan.meta?.subtitle?[plan.meta.subtitle.x,plan.meta.subtitle.y,plan.meta.subtitle.width,g.subtitle.h]:[g.subtitle.x,g.subtitle.y,g.subtitle.width,g.subtitle.h];
  const faceBox=plan.meta?.faceBox||g.faceBox,fps=T.fps;
  for(const s of T.scenes){
    const sc=s.scene,label=`镜头${s.i+1}`,lay=sceneLayout(g,s,T);
    for(const e of s.env){
      const b=e.box;
      if(b[0]<0||b[1]<0||b[0]+b[2]>g.W||b[1]+b[3]>g.H)errors.push(`${label}${e.name}（含动画范围）超出画布`);
      if(boxHit(b,sub,GAP))errors.push(`${label}${e.name}（含入场/转场动画范围）离字幕区不足${GAP}px`);
      if(!sc.overlay&&g.platform.some(z=>boxHit(e.static,z)))errors.push(`${label}${e.name}进入平台占用区（顶部/右侧按钮/底部文案）`);
    }
    const head=s.env.find(e=>e.name==='标题'),card=s.env.find(e=>e.name!=='标题');
    if(head&&card&&boxHit(head.static,card.box,GAP))errors.push(`${label}标题与${card.name}动画范围间距不足${GAP}px`);
    if(sc.overlay&&s.env.some(e=>boxHit(e.box,faceBox)))errors.push(`${label}真人上的包装压到人脸区，向下移或改小`);
    if(sc.title&&textWidth(sc.title,titleSize(g,sc.title))*(sc.placement?.scale||1)>g.heading.w)errors.push(`${label}标题「${sc.title}」超出标题区宽度`);
    if(sc.accent&&textWidth(sc.accent,accentSize(g))>g.heading.w)errors.push(`${label}副标题「${sc.accent}」超出标题区宽度`);
    if(s.state.reason&&sc.pip!=='hidden'&&!sc.overlay)warnings.push(`${label}人物窗会被隐藏：${s.state.reason}；挪开图文或人物窗`);
    // 人物窗缩放全程不压图文（逐帧；cutout 透明抠像三明治模式允许人物前景叠于实景与大字前方）
    for(let t=s.start;t<s.end;t+=1/fps){const p=samplePresenter(T.changes,t,T.canvas);if(p.opacity>.02&&p.kind!=='cutout'&&sc.pip!=='cutout'&&!sc.overlay&&s.env.some(e=>boxHit(e.box,p.box,GAP))){errors.push(`${label}在${fmt(t)}人物窗与图文动画范围不足${GAP}px`);break;}}
    // 相邻镜头图文不同时出现
    const prev=T.scenes[s.i-1];
    if(prev&&s.start<prev.end-1e-3&&s.env.some(e=>prev.env.some(f=>boxHit(e.box,f.box,GAP))))errors.push(`${label}与上一镜图文在${fmt(s.start)}–${fmt(prev.end)}同时出现且位置重叠`);
    // 字号比例与溢出
    const cards=lay.slides?lay.slides.map((x,k)=>({name:`第${k+1}张卡`,l:x,box:[0,0,x.w,x.h]})):[{name:card?.name||'卡片',l:lay,box:[0,0,lay.box[2],lay.box[3]]}];
    if(lay.overflowY)errors.push(`${label}金句卡文字竖排也放不下，删字或改用大卡`);
    for(const {name,l,box} of cards){
      const solid=l.parts.filter(p=>!['photo','bg','face'].includes(p.kind));
      for(const p of solid){
        if(p.fit&&!p.fit.ok)errors.push(`${label}${name}「${p.text||textOf(sc,p,s)}」字号压到${p.fit.size}px（下限${Math.max(p.fit.minFont,Math.round(p.fit.lo*p.fit.refH))}px）仍放不下（可用宽${p.fit.avail}px）；删字或换版式`);
        else if(p.fit&&(p.fit.ratio<p.fit.lo-.002||p.fit.ratio>p.fit.hi+.002)&&p.fit.size!==p.fit.minFont)warnings.push(`${label}${name}字号${p.fit.size}px 占卡高${(p.fit.ratio*100).toFixed(1)}%，超出${p.role}比例${p.fit.lo*100}–${p.fit.hi*100}%`);
        const pad=Math.min(l.pad,l.padY)-1;
        if(p.box[0]<pad*.5||p.box[1]<pad*.5||p.box[0]+p.box[2]>box[2]-pad*.5||p.box[1]+p.box[3]>box[3]-pad*.5)errors.push(`${label}${name}的${p.kind==='text'?'文字':'元素'}溢出卡片可用区（内边距≥卡宽6%）`);
      }
      for(let a=0;a<solid.length;a++)for(let b=a+1;b<solid.length;b++)if(boxHit(solid[a].box,solid[b].box,INNER_GAP-1)&&!(solid[a].kind==='mark'&&solid[b].kind==='mark'))errors.push(`${label}${name}内${solid[a].id}与${solid[b].id}重叠或间距不足${INNER_GAP}px`);
    }
    if(s.mode==='carousel'||s.mode==='tunnel'){
      const raw=(sc.items||[]).filter(i=>i.image||i.video).length+(sc.slides||[]).filter(i=>i.image||i.video).length;
      if(raw>MAX_SLIDES)errors.push(`${label}轮播${raw}张，最多${MAX_SLIDES}张`);
      if(s.mode==='carousel'&&carouselMinGap(g.carousel,g.carousel.step)<GAP)errors.push(`${label}轮播相邻卡片推移时间距不足${GAP}px`);
      const d=s.mode==='tunnel'?DUR.tunnel:DUR.carousel;
      s.slides.slice(1).forEach((x,k)=>{if(x.at-s.slides[k].at<d-1e-6)warnings.push(`${label}第${k+2}张与上一张只隔${(x.at-s.slides[k].at).toFixed(2)}秒，切换动画（${d}秒）会挤在一起`);});
    }
  }
}
const textOf=(sc,p,s)=>{const m=p.id.match(/^item(\d+)$/);return m?sc.items?.[+m[1]]?.text:p.id==='text'?(sc.items||[]).map(i=>i.text).join('/'):p.id;};
// 人物窗规则：观点/金句/情绪→全屏或放大；数据/实景/轮播→小窗；句中不切；相邻镜头不来回跳；同形小窗；缩放连续无跳帧。
export const PRESENTER_RULES=[
 '全屏（overlay）只用于观点、金句、情绪镜头（sticker/type）；数据、实景、轮播、对照、重点镜头用小窗或隐藏',
 '人物窗状态只在句子边界或停顿处切换（字幕句中±0.15秒内不得切换），全屏→小窗最多提前0.3秒起缩',
 '每种状态至少保持2秒；全屏→小窗→全屏 中间小窗不足3.5秒给出提示；两次缩放之间至少隔0.3秒',
 '相邻小窗镜头保持同一形状（圆窗/矩形窗不来回换）',
 '图文让位：人物窗放大前图文先退场，缩小后等人物窗让出动画包络+24px 再进场；真人全屏金句卡在放大停稳后进场、缩小开始前退场；无空位时隐藏人物窗',
 '统一 SMOOTH 缓动，位置/尺寸/圆角/透明度逐帧连续，单帧边缘位移不超过画面长边10%，不闪烁',
];
export function lintPresenter(plan,T,errors,warnings){
  const caps=plan.captions||[],fps=T.fps,[W,H]=T.canvas;
  for(const s of T.scenes)if(s.scene.overlay&&!['sticker','type'].includes(s.scene.kind))errors.push(`镜头${s.i+1}（${s.scene.kind}）设为全屏人物：全屏只用于观点/金句/情绪镜头，数据/实景/轮播镜头请用小窗`);
  for(const c of T.changes){
    const cap=caps.find(x=>c.at>x.start+.15&&c.at<x.end-.15);
    if(cap)errors.push(`人物窗在${fmt(c.at)}${ZH_WIN[c.from.kind]}→${ZH_WIN[c.to.kind]}，落在字幕「${cap.text}」句中；切换放在句子边界或停顿处`);
    const pre=caps.find(x=>c.start>x.start&&c.start<x.end-.3&&x.end<=c.at+.15);
    if(pre)warnings.push(`人物窗在${fmt(c.start)}提前起动，句尾「${pre.text}」还剩${(pre.end-c.start).toFixed(2)}秒`);
    for(let t=c.start;t<c.end;t+=1/fps){const a=samplePresenter(T.changes,t,T.canvas),b=samplePresenter(T.changes,t+1/fps,T.canvas);
      const d=Math.max(Math.abs(a.box[0]-b.box[0]),Math.abs(a.box[1]-b.box[1]),Math.abs(a.box[0]+a.box[2]-b.box[0]-b.box[2]),Math.abs(a.box[1]+a.box[3]-b.box[1]-b.box[3]));
      if(d>Math.max(W,H)*.1||Math.abs(a.opacity-b.opacity)>.4){errors.push(`人物窗在${fmt(t)}单帧跳动${Math.round(d)}px，缩放不连续`);break;}}
  }
  // 状态段（全屏/小窗/隐藏）
  const segs=[];let cls='full',t0=0;
  for(const c of T.changes){const k=windowClass(c.to.kind);if(k===cls)continue;segs.push({cls,from:t0,to:c.at});cls=k;t0=c.at;}
  segs.push({cls,from:t0,to:plan.meta?.duration||t0});
  const ZH={full:'全屏',small:'小窗',hidden:'隐藏'};
  segs.forEach((g,i)=>{if(i===0||i===segs.length-1)return;const d=g.to-g.from;
    if(d<2)errors.push(`人物窗「${ZH[g.cls]}」只保持${d.toFixed(2)}秒（${fmt(g.from)}–${fmt(g.to)}），相邻镜头来回切；合并镜头或保持同一状态`);
    else if(g.cls==='small'&&segs[i-1].cls==='full'&&segs[i+1].cls==='full'&&d<3.5)warnings.push(`人物窗 全屏→小窗→全屏 中间只隔${d.toFixed(2)}秒，放大缩小过于频繁`);});
  for(let i=1;i<T.changes.length;i++){const a=T.changes[i-1],b=T.changes[i];if(b.start-a.end<.3&&b.at-a.at<1.2)errors.push(`人物窗在${fmt(a.at)}与${fmt(b.at)}连续变化，两次缩放挤在一起`);}
  const sc=plan.scenes||[];
  for(let i=1;i<sc.length;i++){const a=T.scenes[i-1].state.kind,b=T.scenes[i].state.kind;if(['circle','rect'].includes(a)&&['circle','rect'].includes(b)&&a!==b&&Math.abs(sc[i-1].to-sc[i].from)<.05)warnings.push(`镜头${i}→${i+1}人物小窗由${ZH_WIN[a]}换成${ZH_WIN[b]}，相邻小窗保持同一形状更稳`);}
}
// 色彩多样性：按时长统计色调占比，单一色调>60%报错、>45%提示；15秒以上至少用3种色调。
// 数字跳动：每个带数字的文字，在落定期限（退场/换下一张）前 0.3s 必须已等于原文终值，之后每帧都精确等于原文（终值硬钳制）。
// 只用分镜数据和 rules.mjs 的同一个 countText，不渲染画面，几毫秒跑完。
export function lintCount(plan,T,errors,warnings,{fps=T.fps||30}={}){
  const list=[];
  for(const s of T.scenes){
    const L=`镜头${s.i+1}`;
    if(s.slides.length)s.slides.forEach((sl,k)=>{if(isCounted(sl.text))list.push({L:`${L}第${k+1}张`,text:sl.text,at:sl.at+.08,deadline:sl.countDeadline});});
    else (s.scene.items||[]).forEach((it,j)=>{if(isCounted(it.text))list.push({L,text:it.text,at:s.items[j]+.08,deadline:s.countDeadline});});
  }
  for(const c of list){
    const w=countWindow(c.at,c.deadline);
    if(c.at>=c.deadline-COUNT.settle){errors.push(`${c.L}「${c.text}」出现时离退场不足${COUNT.settle}秒，数字来不及看清；提前出现或延长镜头`);continue;}
    if(w.end>c.deadline-COUNT.settle+1e-6)errors.push(`${c.L}「${c.text}」数字跳动在${w.end.toFixed(2)}秒才落定，晚于退场前${COUNT.settle}秒（${(c.deadline-COUNT.settle).toFixed(2)}秒）`);
    for(let t=w.end;t<=c.deadline+1e-6;t+=1/fps){const v=countText(c.text,t,c.at,c.deadline);if(v!==c.text){errors.push(`${c.L}「${c.text}」在${t.toFixed(2)}秒显示为「${v}」，落定后必须精确等于原文`);break;}}
    if(w.dur>0&&w.dur<COUNT.dur-1e-6)warnings.push(`${c.L}「${c.text}」可用时间短，数字跳动压缩为${w.dur.toFixed(2)}秒`);
    if(w.dur===0)warnings.push(`${c.L}「${c.text}」可用时间不足${(COUNT.min+COUNT.settle).toFixed(2)}秒，不做跳动，直接显示终值`);
  }
  return list.map(c=>({...c,...countWindow(c.at,c.deadline)}));
}
// 金句卡：首句与卡片几乎同时出现（空白≤QUOTE.maxBlank）；轮播舞台内部边缘必须柔和渐隐（≥CAROUSEL_FADE_MIN）。
export function lintQuoteAndStage(plan,T,errors){
  for(const s of T.scenes)if(s.mode==='quote'&&s.items.length){const blank=s.items[0]-s.start;if(blank>QUOTE.maxBlank+1e-6)errors.push(`镜头${s.i+1}金句卡进场后${blank.toFixed(2)}秒才出字，空白须≤${QUOTE.maxBlank}秒`);}
  const g=T.g,c=g.carousel,[x,,w]=c.stage;
  if(T.scenes.some(s=>s.mode==='carousel')){
    if(x>0&&c.fade[0]<CAROUSEL_FADE_MIN||x+w<g.W&&c.fade[1]<CAROUSEL_FADE_MIN)errors.push(`轮播舞台在画面内部的边缘渐隐不足${CAROUSEL_FADE_MIN}px，切换时会出现硬裁切边`);
    if(g.platform.some(z=>boxHit(z,c.stage)))errors.push('轮播舞台进入平台按钮区');
  }
}
export function lintTone(plan,T,errors,warnings){
  for(const [i,s] of (plan.scenes||[]).entries())if(s.tone!==undefined&&!isTone(s.tone))errors.push(`镜头${i+1}色调「${s.tone}」不存在，可选 ${Object.keys(TONES).join('/')}`);
  const shares=toneShares(T),list=Object.entries(shares);if(!list.length)return shares;
  const [top,v]=list[0],pct=Math.round(v*100),long=(plan.meta?.duration||0)>=15&&(plan.scenes||[]).length>=3;
  if(!long)return shares;
  if(v>.6)errors.push(`色调「${TONES[top].zh}」占全片${pct}%，颜色过于单一；按卡片语义轮换或给镜头指定 tone`);
  else if(v>.45)warnings.push(`色调「${TONES[top].zh}」占全片${pct}%，偏多；可再轮换一些`);
  if((plan.meta?.duration||0)>=15&&list.length<3)warnings.push(`全片只用了${list.length}种色调，建议至少3种（黑金/冰蓝/青绿/暖橙/淡紫）`);
  return shares;
}

const REVIEW_KEYS=['foreigners','rmb','flags','religious','textInImage'];
const CTA=/关注|点赞|三连|转发|收藏|评论区|一键/;
// 分镜阶段的设计静态检查：渲染前发现问题，不靠先渲染再看。返回 errors（阻止导出）与 warnings。
export function lintDesign(ep, {peak=peakOf,blue=blueRatio}={}) {
  const {plan,registry}=ep, errors=[], warnings=[], n=normalize;
  const G=LAYOUT_CHECK[plan.meta?.aspect||'9:16']||LAYOUT_CHECK['9:16'];
  const faceBox=plan.meta?.faceBox||G.faceBox;
  for(const [i,c] of (plan.captions||[]).entries()) {
    const label=`字幕${i+1}「${c.text}」`;
    if(/[\p{P}\p{S}]/u.test(c.text))errors.push(`${label}含标点；字幕不用标点，用空格分隔`);
    if(!c.key)errors.push(`${label}缺少重点词 key`);
    else if(!c.text.includes(c.key))errors.push(`${label}的重点词「${c.key}」不在字幕里`);
    if(n(c.text).length>G.maxChars)warnings.push(`${label}超过${G.maxChars}字，导出时会拆成两段单行`);
  }
  for(const [i,s] of (plan.scenes||[]).entries()) {
    const label=`镜头${i+1}`, nodes=[...(s.items||[]),...(s.summary?[s.summary]:[])];
    const texts=[s.title,s.accent,...nodes.map(x=>x.text)].filter(Boolean);
    const total=texts.reduce((sum,x)=>sum+n(x).length,0);
    const maxTotal=['card-stream','board','chart','tags','ticker','combo','flow'].includes(s.visual)?28:20;
    if(total>maxTotal)errors.push(`${label}一屏文字${total}字，超过${maxTotal}字；删减到关键词`);
    for(const text of texts){if(n(text).length>10)errors.push(`${label}「${text}」过长，组件文字不超过10字`);else if(n(text).length>8)warnings.push(`${label}「${text}」偏长，建议8字以内`);}
    for(const text of texts)if(CTA.test(text))errors.push(`${label}「${text}」是引导关注点赞类文字，包装里不放`);
  }
  // 2.1 guided 模式逐句 MG 覆盖与节奏多样性提醒：确保每句台词都有动画元素呼应，避免连弹厚重方框卡
  if(plan.meta?.editorial==='guided'&&(plan.captions||[]).length>=4){
    const r=guidedRhythmReport(plan);
    if(r.uncovered.length){
      const sample=r.uncovered.slice(0,3).map(u=>`「${u.text}」@${u.start.toFixed(1)}s`).join('、');
      warnings.push(`逐句 MG 覆盖率 ${Math.round(r.coverage*100)}%（${r.coveredCaptions}/${r.totalCaptions}句），有${r.uncovered.length}句缺少对应动效：${sample}${r.uncovered.length>3?'…':''}；可用 kinetic/tags/ticker/callout/stat/stamp/combo 补齐`);
    }
    if(r.maxCardRun>=3)warnings.push(`连续${r.maxCardRun}个镜头都是卡片类组件，建议穿插无框动态文字（kinetic/ticker）、磨砂标签（tags）、悬浮图标（callout）、组合动效（combo）或 B-roll`);
    if((plan.meta?.duration||0)>=20&&r.nonCardCount===0)warnings.push('全片未安排非卡片轻量 MG（kinetic/tags/ticker/callout/stat/stamp/combo），画面易显呆板');
    if((plan.meta?.duration||0)>=20&&r.brollCount===0)warnings.push('全片未安排 B-roll（footage 实景视频 / card-stream 图片卡片流 / board 讲解画布），建议在场景化或机制讲解段切入');
  }
  // 包装不复述字幕（rules.mjs echoIssues，阈值 ECHO.minRun，数据标签白名单 ECHO.dataLabel）
  for(const e of echoIssues(plan))errors.push(`镜头${e.scene+1}${e.where}「${e.text}」复述字幕「${e.caption}」（${e.why}）；卡片文字要补充或升华字幕：提炼观点词、换角度或给结论，不照抄原句`);
  // 动画全程碰撞、字号比例、人物窗规则、色彩多样性（规则与渲染共用 rules.mjs）
  const T=planTiming(plan);
  lintLayout(plan,T,errors,warnings);
  lintPresenter(plan,T,errors,warnings);
  lintTone(plan,T,errors,warnings);
  lintCount(plan,T,errors,warnings);
  lintQuoteAndStage(plan,T,errors);
  const assets=new Map((registry.assets||[]).map(a=>[a.id,a])), byFile=new Map((registry.assets||[]).map(a=>[a.file,a]));
  const used=new Set([...(plan.scenes||[]).flatMap(s=>[s.assetId,...(s.items||[]).map(i=>i.assetId),...(s.slides||[]).map(i=>i.assetId)]),byFile.get(plan.background)?.id].filter(Boolean));
  // 画面充实度与色调（规划阶段）：实景镜头占比、铺底实景是否偏蓝、没有实景的纯文字镜头。
  const stats=footageStats(plan);
  if(plan.meta?.editorial!=='guided'&&!plan.background&&!['texture','gradient','blur'].includes(plan.meta?.backdrop))warnings.push('没有铺底实景（plan.background），背景会退回暖黑质感底；建议按文案找一张城市/楼盘实景');
  if(plan.meta?.editorial!=='guided'&&stats.realRatio<.5)warnings.push(`实景镜头只占${Math.round(stats.realRatio*100)}%，画面偏空；给更多镜头安排实景图片或视频（scripts/footage-slots.mjs 可列出槽位）`);
  const bgFile=plan.background&&ep.assetPaths?.get(plan.background);
  if(bgFile){const r=blue(bgFile);if(r>.45)errors.push(`铺底实景偏蓝（蓝色像素${Math.round(r*100)}%），换暖调或黄昏/室内实景`);else if(r>.25)warnings.push(`铺底实景蓝色像素${Math.round(r*100)}%，偏冷；渲染会压暖，最好换暖调素材`);}
  for(const id of used){const a=assets.get(id);if(!a)continue;
    if(!a.review||REVIEW_KEYS.some(k=>a.review[k]!==false))errors.push(`素材${id}缺少审核标记或未通过：review 需写明 ${REVIEW_KEYS.join('/')} 均为 false（无外国人、无人民币、无国旗国徽、无宗教建筑、图片不带字）`);}
  // 音效：授权、音量、峰值与画面动作对位（±0.12秒）、彼此不叠、关键转场有音效。
  const motion=motionEvents(T),events=[...motion.map(e=>e.t),...(plan.scenes||[]).flatMap(s=>[s.from,s.to])];
  const peaks=new Map(),hits=[];
  for(const [i,s] of (plan.sfx||[]).entries()) {
    const label=`音效${i+1}（${s.file}）`, a=byFile.get(s.file);
    if(!a||!/CC0|自录|自制/i.test(a.license||''))errors.push(`${label}需登记来源，授权须为 CC0 或自录`);
    if(s.volume>.35)errors.push(`${label}音量${s.volume}过高，压在人声下（≤0.35）`);
    const file=ep.assetPaths?.get(s.file);if(!file)continue;
    if(!peaks.has(file))peaks.set(file,peak(file));
    const hit=s.at+peaks.get(file),near=Math.min(...events.map(e=>Math.abs(e-hit)));hits.push({hit,label});
    if(!(near<=.12))errors.push(`${label}峰值落在${hit.toFixed(2)}秒，离最近的画面动作${near.toFixed(2)}秒；起播时间 = 动作时间 − 峰值偏移${peaks.get(file).toFixed(2)}秒`);
  }
  hits.sort((a,b)=>a.hit-b.hit).forEach((h,i,arr)=>{if(i&&h.hit-arr[i-1].hit<.15)warnings.push(`${arr[i-1].label}与${h.label}峰值只差${(h.hit-arr[i-1].hit).toFixed(2)}秒，会糊在一起`);});
  if(plan.sfx?.length){const key=motion.filter(e=>/relay|zoom|slide|tunnelPush/.test(e.type)&&e.t<(plan.meta?.duration??Infinity)-.05),miss=key.filter(e=>!hits.some(h=>Math.abs(h.hit-e.t)<=.12));
    if(miss.length)warnings.push(`${miss.length}个关键动作没有音效：${miss.slice(0,4).map(e=>`${e.label}@${e.t.toFixed(2)}`).join('、')}${miss.length>4?'…':''}（scripts/sfx-plan.mjs 可自动生成）`);}
  else if(motion.length)warnings.push('本期还没有音效轨；运行 node scripts/fetch-sfx.mjs 与 node scripts/sfx-plan.mjs 自动生成');
  return {errors,warnings};
}

// ======== 音效：类别、事件映射与自动编排（规划阶段生成 plan.sfx） ========
// 每类音效每期现搜（Freesound「Creative Commons 0」），模板不内置音效文件；音量是相对人声归一后的增益（≤0.35）。
export const SFX_CATS={
 boom:{zh:'章节重低音',queries:['cinematic boom','sub drop impact'],dur:[.3,1.6],volume:.35,pri:10},
 shutter:{zh:'实拍快门',queries:['camera shutter','dslr click'],dur:[.08,.6],volume:.34,pri:9},
 whoosh:{zh:'接力推移',queries:['swoosh pass','swish transition'],dur:[.2,1.4],volume:.30,pri:8},
 depth:{zh:'纵深推进',queries:['fast whoosh','whoosh quick'],dur:[.2,1.4],volume:.28,pri:7},
 swell:{zh:'人物窗放大/缩小',queries:['soft whoosh','whoosh air soft'],dur:[.2,1.6],volume:.24,pri:6},
 slide:{zh:'轮播切换',queries:['card slide','swipe whoosh short','swish short'],dur:[.12,.9],volume:.26,pri:5},
 pop:{zh:'卡片入场',queries:['ui pop soft','soft pop click'],dur:[.05,.6],volume:.24,pri:4},
 count:{zh:'数字计数',queries:['counter ticking','digital counter'],dur:[.2,1.5],volume:.24,pri:3},
 check:{zh:'打勾',queries:['soft ding','light bell ding'],dur:[.2,1.6],volume:.32,pri:8},
 strike:{zh:'划掉/打叉',queries:['marker swipe','pen strike swipe','swipe'],dur:[.1,.8],volume:.33,pri:8},
 shimmer:{zh:'金句卡',queries:['shimmer sparkle soft','magic shimmer short'],dur:[.2,1.6],volume:.25,pri:7},
};
export const SFX_FOR_EVENT={zoomIn:'swell',zoomOut:'swell',relayPush:'whoosh',relayDepth:'depth',tunnelPush:'slide',slide:'slide',cardIn:'pop',quoteIn:'shimmer',countEnd:'count',check:'check',strike:'strike',item:'pop'};
// 自动编排：动作事件 → 类别 → 本期登记的音效文件；起播 = 动作时间 − 峰值偏移；高优先级先占位，minGap 秒内不再叠低优先级音效。
export function planSfx(plan,registry,peakOfFile,{minGap=.28}={}){
  const T=planTiming(plan),files={};
  for(const a of registry.assets||[])for(const tag of a.tags||[])if(tag.startsWith('sfx:')&&!files[tag.slice(4)])files[tag.slice(4)]=a.file;
  const dur=plan.meta?.duration??Infinity;
  const special=[];
  // 4.0 cinema 专属高能音效对位：抠像章节重低音 Boom + 档案相框/拉帘快门 Shutter
  if(plan.meta?.style==='cinema'){
    for(const [i,sc] of (plan.scenes||[]).entries()){
      if(sc.pip==='cutout'&&files.boom)special.push({t:+(sc.from+.06).toFixed(3),type:'relayDepth',cat:'boom',label:`镜头${i+1}章节重低音`});
      if(sc.visual==='card-stream'){
        const items=sc.items||[];
        if(items.length>=3&&files.shutter)items.forEach((it,k)=>special.push({t:+(it.at+.04).toFixed(3),type:'slide',cat:'shutter',label:`镜头${i+1}档案快门${k+1}`}));
        else if(items.length===2){
          if(files.shutter)special.push({t:+(sc.from+.06).toFixed(3),type:'relayDepth',cat:'shutter',label:`镜头${i+1}光学拉帘开场`});
          if(files.whoosh&&Number.isFinite(items[1]?.at))special.push({t:+(items[1].at+.06).toFixed(3),type:'slide',cat:'whoosh',label:`镜头${i+1}光学拉帘划开`});
        }
      }
    }
  }
  const events=[
    ...special.filter(e=>e.t<dur-.05),
    ...motionEvents(T).map(e=>({...e,cat:SFX_FOR_EVENT[e.type]})).filter(e=>e.cat&&files[e.cat]&&e.t<dur-.05),
  ];
  events.sort((a,b)=>SFX_CATS[b.cat].pri-SFX_CATS[a.cat].pri||a.t-b.t);
  const chosen=[];
  for(const e of events){
    if(chosen.some(c=>Math.abs(c.t-e.t)<minGap))continue;
    const peak=peakOfFile(files[e.cat]),at=+(e.t-peak).toFixed(3);
    if(at<0||at>=dur)continue;
    const volume=e.type==='item'?Math.min(.22,SFX_CATS[e.cat].volume):SFX_CATS[e.cat].volume;
    chosen.push({t:e.t,at,file:files[e.cat],volume,kind:e.cat,event:e.type,label:e.label,peak:+peak.toFixed(3)});
  }
  return chosen.sort((a,b)=>a.at-b.at).map(({t,...x})=>({...x,hit:+t.toFixed(3)}));
}
