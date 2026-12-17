// 口播包装规则（唯一来源，纯 JS）：画幅几何、卡片版式与字号比例、人物窗时间线、转场与内容时间窗、
// 色板轮换、画面动作事件。渲染器（TS 引入）、包装台、规划阶段检查（scripts/episode-lib.mjs）与测试共用这一份，不再镜像常量。

export const GAP=24, INNER_GAP=12;
export const SMOOTH=x=>{const t=Math.max(0,Math.min(1,x));return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;};
export const DUR={enter:.56,stagger:.045,focus:.42,exit:.34,glint:.8,handoff:.5,carousel:.7,tunnel:.45};
// 纵深转场与「穿越」退场的缩放幅度（只做 3.5%，保证动画包络不越出安全间距）。
export const DEPTH=.035;
const len=s=>[...String(s??'')].length;
export const overlaps=(a,b,gap=0)=>!!a&&!!b&&a[0]<b[0]+b[2]+gap&&a[0]+a[2]+gap>b[0]&&a[1]<b[1]+b[3]+gap&&a[1]+a[3]+gap>b[1];
export const unionBox=boxes=>{const x=Math.min(...boxes.map(b=>b[0])),y=Math.min(...boxes.map(b=>b[1]));return [x,y,Math.max(...boxes.map(b=>b[0]+b[2]))-x,Math.max(...boxes.map(b=>b[1]+b[3]))-y];};

// ---------- 数字跳动（通用硬规则） ----------
// 文字里的数字：阿拉伯数字或「三成」「七折」这类比例。返回数字在文字里的位置，供跳动动画替换数字部分。
const CN_NUM={一:1,二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10};
export function numberOf(text){
  const m=text.match(/(\d+(?:\.\d+)?)\s*(%|成|折|万|年|分钟|小时|倍|平|米|套|天|个)?/);
  if(m){const v=Number(m[1]);const unit=m[2]||"";const ratio=unit==="%"?v/100:unit==="成"?v/10:unit==="折"?v/10:undefined;return {start:m.index,len:m[0].length-unit.length,value:v,decimals:(m[1].split(".")[1]||"").length,ratio:ratio!==undefined&&ratio>0&&ratio<=1?ratio:undefined};}
  const c=text.match(/([一二三四五六七八九十])(成|折)/);
  if(c)return {start:c.index,len:1,value:CN_NUM[c[1]],decimals:0,ratio:CN_NUM[c[1]]/10,chinese:true};
  return undefined;
}
// 跳动时长 dur 最长 1.1s；必须在「文字开始退场/被下一张替换」之前至少 settle=0.3s 落到终值；可用时间不足 min 时不跳，直接显示终值。
// 轮播舞台边缘：舞台在画面内部的边一律用 ≥24px 的柔和渐隐遮罩（不硬裁切），焦点卡静止时不落进渐隐区。
export const CAROUSEL_FADE_MIN=24;
// 金句卡：首句文字在卡片开始进场后 lead 秒内出现（空白≤0.08s）；首句晚于卡片时卡片推迟进场对齐首句。对错标记比文字晚 markDelay 秒弹出。
export const QUOTE={lead:.05,maxBlank:.08,markDelay:.35};
// 人声优先混音（通用）：音效与背景音乐先混成一轨 [fx]，用人声做侧链压缩（说话时压低、停顿恢复），再与人声混合并限幅。
// 验收：人声段内音效能量须比人声低 ≥ DUCK.minMarginDb（npm test 用合成信号验证，演示期用测试人声验证）。
export const DUCK={threshold:.04,ratio:5,attack:8,release:260,makeup:1,limit:.95,minMarginDb:6};
export function duckGraph(fxInputs,duration,voice='[voice]',out='[aout]'){
  if(!fxInputs.length)return [`${voice}alimiter=limit=${DUCK.limit}:level=false${out}`];
  return [`${fxInputs.join('')}amix=inputs=${fxInputs.length}:duration=longest:normalize=0,apad,atrim=duration=${duration}[fx]`,`${voice}asplit=2[vmain][vsc]`,
    `[fx][vsc]sidechaincompress=threshold=${DUCK.threshold}:ratio=${DUCK.ratio}:attack=${DUCK.attack}:release=${DUCK.release}:makeup=${DUCK.makeup}[fxd]`,
    `[vmain][fxd]amix=inputs=2:duration=first:normalize=0,alimiter=limit=${DUCK.limit}:level=false${out}`];
}
export const COUNT={dur:1.1,settle:.3,min:.35};
export const isCounted=text=>{const n=text?numberOf(text):undefined;return !!n&&!n.chinese;};
export function countWindow(at,deadline=Infinity){
  const dur=Math.min(COUNT.dur,deadline-COUNT.settle-at);
  return dur>=COUNT.min?{at,dur,end:at+dur}:{at,dur:0,end:at};
}
// 当前帧显示的文字：跳动结束（含之后）直接返回原文——终值硬钳制，不靠取整；跳动中用三次缓出、绝不超过终值。
export function countText(text,t,at,deadline=Infinity){
  const n=numberOf(text);if(!n||n.chinese)return text;
  const w=countWindow(at,deadline);if(w.dur<=0||t>=w.end)return text;
  const x=Math.max(0,Math.min(1,(t-at)/w.dur)),p=1-Math.pow(1-x,3);
  const step=Math.pow(10,-n.decimals),v=Math.min(n.value-step,Math.round(n.value*p/step)*step);
  return text.slice(0,n.start)+Math.max(0,v).toFixed(n.decimals)+text.slice(n.start+n.len);
}

// ---------- 画幅几何 ----------
const P_HERO=[64,540,820,740], L_HERO=[96,240,1360,620];
export const GEOM={
 '9:16':{aspect:'9:16',W:1080,H:1920,fontScale:1,typeScale:1,
  heading:{x:64,y:330,w:530},dock:{circle:[656,238,220,220,110],rect:[630,205,230,286,28],pill:[548,214,328,210,28],split:[68,204,812,412,30]},
  platform:[[0,0,1080,180],[900,520,180,1080],[0,1550,1080,370]],faceBox:[300,380,480,560],safe:[64,190,836,1320],
  subtitle:{x:180,y:1410,width:720,h:90,font:48,maxChars:13},overlayBox:[64,1050,820,280],hero:P_HERO,
  carousel:{w:852,h:700,side:.56,rot:16,persp:1800,stage:[0,540,900,740],cx:450,fade:[24,24]},relay:[0,40],enterDy:36,compareDir:'col',minFont:28},
 '16:9':{aspect:'16:9',W:1920,H:1080,fontScale:.9,typeScale:1.32,
  heading:{x:96,y:116,w:900},dock:{circle:[1580,110,240,240,120],rect:[1556,92,280,350,28],pill:[1496,108,340,224,28],split:[1400,104,440,740,30]},
  platform:[[0,0,1920,60],[0,1010,1920,70]],faceBox:[640,90,640,640],safe:[96,60,1364,950],
  subtitle:{x:360,y:930,width:1200,h:90,font:48,maxChars:22},overlayBox:[96,540,520,320],hero:L_HERO,
  carousel:{w:520,h:540,side:.84,rot:12,persp:2000,stage:[24,240,1508,620],cx:778,fade:[40,40]},relay:[80,0],enterDy:36,compareDir:'row',minFont:24},
};
export const GEOM_XIAOLIN={
 '9:16':{...GEOM['9:16'],style:'xiaolin',
  heading:{x:56,y:192,w:620},
  dock:{circle:[814,184,210,210,105],rect:[764,184,260,224,24],pill:[696,184,328,204,24],split:[56,184,968,430,26]},
  platform:[[0,0,1080,168],[0,1556,1080,364]],
  safe:[56,176,968,1372],
  subtitle:{x:70,y:1432,width:940,h:88,font:48,maxChars:13},
  overlayBox:[56,1124,968,256],
 },
 '16:9':{...GEOM['16:9'],style:'xiaolin'},
};
// 3.0 实景大片百万剪辑师几何（cinema）：
// 严禁横向宽扁人物框裁切竖屏人头！所有小窗均为竖向人像黄金比例或圆窗，完整保留头顶+下巴+肩部留白；
// 同时支持 pip:'hidden' 全画幅 B-roll / 视频框演示 / 对比帘 / 白纸黑字图表（不强求每镜都有人物）。
export const GEOM_CINEMA={
 '9:16':{...GEOM_XIAOLIN['9:16'],style:'cinema',
  heading:{x:56,y:192,w:660},
  dock:{circle:[808,184,216,216,108],rect:[776,184,248,320,24],pill:[754,184,270,336,30],split:[360,184,360,440,28]},
  platform:[[0,0,1080,168],[0,1556,1080,364]],
  safe:[56,176,968,1372],
  subtitle:{x:64,y:1430,width:952,h:88,font:48,maxChars:13},
  overlayBox:[56,1124,968,256],
 },
 '16:9':{...GEOM['16:9'],style:'cinema'},
};
export const geomFor=(aspect,style)=>{
  const key=aspect==='16:9'?'16:9':'9:16';
  if(style==='cinema')return GEOM_CINEMA[key];
  if(style==='xiaolin')return GEOM_XIAOLIN[key];
  return GEOM[key];
};

// ---------- 轮播几何：透视投影后相邻两张卡在推移全程保持 ≥24px ----------
export function carouselPose(c,pos,step){
  const a=Math.abs(pos),sg=Math.sign(pos)||1,a1=Math.min(a,1);
  return {dx:sg*(step*a1+Math.max(0,a-1)*step*.5),sc:1-(1-c.side)*a1,rot:sg*c.rot*a1,
    opacity:a<=1?1:Math.max(0,1-(a-1)/.9),bright:1-.14*a1,blur:a1*1,z:Math.round(20-a*10)};
}
// CSS：translateX(dx) rotateY(rot) scale(sc)，透视原点在轮播区中心。返回投影后的左右边与半高。
export function carouselExtent(c,pos,step){
  const p=carouselPose(c,pos,step),th=p.rot*Math.PI/180,half=c.w*p.sc/2,hh=c.h*p.sc/2;
  const pts=[-half,half].map(x=>{const X=p.dx+x*Math.cos(th),Z=-x*Math.sin(th),f=c.persp/(c.persp-Z);return {x:X*f,h:hh*f};});
  return {x0:Math.min(pts[0].x,pts[1].x),x1:Math.max(pts[0].x,pts[1].x),hh:Math.max(pts[0].h,pts[1].h)};
}
export function carouselMinGap(c,step){
  let min=Infinity;for(let u=0;u<=1.0001;u+=.02){const A=carouselExtent(c,-u,step),B=carouselExtent(c,1-u,step);min=Math.min(min,B.x0-A.x1);}
  return min;
}
for(const g of Object.values(GEOM)){let s=Math.ceil(g.carousel.w*.6);while(carouselMinGap(g.carousel,s)<GAP)s+=2;g.carousel.step=s;}
// 轮播舞台：焦点卡中心 cx、舞台裁切区 stage（竖屏右缘止于平台按钮区 x900，切换中的侧卡也不扫进去）、左右渐隐宽 fade；可见范围 = 焦点卡 + 左右侧卡（透视投影）在舞台内的部分。
export function carouselBox(g){
  const c=g.carousel,[sx,sy,sw,sh]=c.stage,cy=sy+sh/2,x0s=[],x1s=[];let hh=c.h/2;
  for(const pos of [-1,0,1]){const e=carouselExtent(c,pos,c.step),a=Math.max(sx,c.cx+e.x0),b=Math.min(sx+sw,c.cx+e.x1);if(b-a>=GAP){x0s.push(a);x1s.push(b);hh=Math.max(hh,e.hh);}}
  const vx0=Math.min(...x0s),vx1=Math.max(...x1s);
  return {stage:c.stage,cx:c.cx,cy,card:[c.cx-c.w/2,cy-c.h/2,c.w,c.h],visible:[Math.round(vx0),Math.round(cy-hh),Math.round(vx1-vx0),Math.round(2*hh)]};
}

// ---------- 字号比例（按卡片尺寸） ----------
// 标题字高≈卡高 8–12%，大数字/主关键词≈18–25%，标签≈4–6%；不低于画幅最小字号；内边距 ≥ 卡宽/卡高 6%（且 ≥24px）。
export const TYPE={title:[.08,.12],big:[.18,.25],label:[.04,.06]};
export const padOf=n=>Math.max(GAP,Math.ceil(n*.06));
export const glyphW=ch=>/[0-9]/.test(ch)?.58:/[.%:,/]/.test(ch)?.42:/[A-Za-z]/.test(ch)?.62:/\s/.test(ch)?.3:1;
export const textWidth=(text,size)=>[...String(text??'')].reduce((s,c)=>s+glyphW(c),0)*size*1.02;
export function fitType(role,text,refH,availW,minFont,pick=.5){
  const [lo,hi]=TYPE[role],lowest=Math.max(minFont,Math.ceil(lo*refH)),want=Math.max(lowest,Math.min(Math.floor(hi*refH),Math.round((lo+(hi-lo)*pick)*refH)));
  const w=textWidth(text,want);let size=w>availW?Math.floor(want*availW/w):want;
  const ok=size>=lowest;size=Math.max(size,Math.min(lowest,want));
  return {role,size,ok,ratio:size/refH,lo,hi,width:Math.ceil(textWidth(text,size)),avail:Math.floor(availW),refH,minFont};
}
export const titleSize=(g,title)=>Math.round((len(title)<=6?80:68)*g.fontScale);
export const accentSize=g=>Math.round(52*g.fontScale);
export function headingBox(g,scene){
  if(!scene.title&&!scene.accent)return null;
  let h=4;if(scene.title)h+=titleSize(g,scene.title)*1.12;if(scene.accent)h+=accentSize(g)*1.2+12;
  return [g.heading.x,g.heading.y,g.heading.w,Math.ceil(h)];
}

// ---------- 卡片版式：每块文字/图形/标签的位置都由这里算出，渲染与检查共用 ----------
const textPart=(id,f,x,y,lineH=1.15)=>({id,kind:'text',role:f.role,size:f.size,ok:f.ok,fit:f,box:[Math.round(x),Math.round(y),f.width,Math.round(f.size*lineH)]});
function dataLayout(g,items){
  const [,,W,H]=g.hero,land=g.aspect==='16:9',pad=padOf(W),padY=padOf(H);
  const photo=land?[Math.round(W*.5),padY,Math.round(W*.5)-padY,H-2*padY]:[pad,padY,W-2*pad,Math.round(H*.42)];
  const ay=land?padY:photo[1]+photo[3]+GAP,area=land?[pad,padY,Math.round(W*.5)-pad-GAP,H-2*padY]:[pad,ay,W-2*pad,H-padY-ay];
  const vs=Math.round(Math.min(area[3]*.42,area[2]*.3)),viz=[area[0]+area[2]-vs,area[1],vs,vs];
  const parts=[{id:'photo',kind:'photo',box:photo},{id:'viz',kind:'viz',box:viz}];
  const besideViz=(y,h)=>y<viz[1]+viz[3]+INNER_GAP&&y+h>viz[1];
  const main=items.at(-1);
  if(main){
    let f=fitType('big',main.text,H,area[2],g.minFont,.6),mh=Math.round(f.size*1.15);
    if(besideViz(area[1]+area[3]-mh,mh)){f=fitType('big',main.text,H,area[2]-vs-GAP,g.minFont,.6);mh=Math.round(f.size*1.15);}
    parts.push(textPart('item'+(items.length-1),f,area[0],area[1]+area[3]-mh));
  }
  let cy=area[1];
  items.slice(0,-1).forEach((it,i)=>{
    let f=fitType('title',it.text,H,area[2],g.minFont,.5);const h=Math.round(f.size*1.15);
    if(besideViz(cy,h))f=fitType('title',it.text,H,area[2]-vs-GAP,g.minFont,.5);
    parts.push(textPart('item'+i,f,area[0],cy));cy+=h+INNER_GAP;
  });
  return {mode:'data',box:g.hero,refH:H,pad,padY,parts};
}
// 对照卡两块的默认角标；角标也是卡片文字，同样受「不复述字幕」约束，字幕里说了「以前/现在」就用 items[i].label 换成别的说法（如 旧思路/新思路）。
export const COMPARE_LABELS=['以前','现在'];
function compareLayout(g,a,b,marks){
  const [,,W,H]=g.hero,pad=padOf(W),padY=padOf(H),row=g.compareDir==='row',iw=W-2*pad,ih=H-2*padY;
  const fw=row?Math.floor((iw-GAP)/2):iw,fh=row?ih:Math.floor((ih-GAP)/2);
  const faces=[[pad,padY,fw,fh],[row?pad+fw+GAP:pad,row?padY:padY+fh+GAP,fw,fh]],parts=[];
  [[a,'title',.25,COMPARE_LABELS[0]],[b,'big',0,COMPARE_LABELS[1]]].forEach(([it,role,pick,label],i)=>{
    if(!it)return;const [fx,fy]=faces[i],fp=padOf(fw),fpy=padOf(fh);
    parts.push({id:'face'+i,kind:'face',box:faces[i]});
    const lf=fitType('label',it.label||label,H,fw/2,g.minFont,.3),chip=[fx+fp,fy+fpy,Math.ceil(lf.width+lf.size*1.4),Math.round(lf.size*1.7)];
    parts.push({id:'chip'+i,kind:'chip',role:'label',size:lf.size,ok:lf.ok,fit:lf,text:it.label||label,box:chip});
    if(marks){const ms=Math.round(lf.size*1.9);parts.push({id:'mark'+i,kind:'mark',box:[fx+fw-fp-ms,fy+fpy,ms,ms]});}
    const f=fitType(role,it.text,H,fw-2*fp,g.minFont,pick),th=Math.round(f.size*1.15);
    parts.push(textPart('item'+i,f,fx+fp,fy+fh-fpy-th));
  });
  return {mode:'compare',box:g.hero,refH:H,pad,padY,faces,parts};
}
function mediaLayout(g,text,box=g.hero){
  const [,,W,H]=box,pad=padOf(W),padY=padOf(H),parts=[{id:'photo',kind:'bg',box:[0,0,W,H]}];
  let top=H-padY;
  if(text){const f=fitType('big',text,H,W-2*pad,g.minFont,.4),th=Math.round(f.size*1.15);top=H-padY-th;parts.push(textPart('text',f,pad,top));}
  const vs=Math.round(Math.min(H*.26,W*.24));parts.push({id:'viz',kind:'viz',box:[W-pad-vs,top-GAP-vs,vs,vs]});
  return {mode:'media',box,refH:H,pad,padY,parts};
}
export function slideLayout(g,w,h,text){
  const pad=padOf(w),padY=padOf(h),parts=[{id:'photo',kind:'bg',box:[0,0,w,h]}];
  const lf=fitType('label','8',h,w,g.minFont,.5),bs=Math.round(lf.size*1.6);
  parts.push({id:'badge',kind:'badge',size:lf.size,box:[pad,padY,bs,bs]});
  let top=h-padY;
  if(text){const f=fitType('title',text,h,w-2*pad,g.minFont,.5),th=Math.round(f.size*1.15);top=h-padY-th;parts.push(textPart('text',f,pad,top));}
  const vs=Math.round(h*.2);parts.push({id:'viz',kind:'viz',box:[w-pad-vs,top-GAP-vs,vs,vs]});
  return {w,h,pad,padY,refH:h,parts};
}
export const tunnelCard=g=>{const [,,W,H]=g.hero;return [Math.round(W*.05),Math.round(H*.05),Math.round(W*.9),Math.round(H*.9)];};
export const quoteBox=(g,overlay)=>overlay?g.overlayBox:[g.hero[0],g.hero[1]+Math.round(g.hero[3]*.3),g.hero[2],Math.round(g.hero[3]*.4)];
function quoteLayout(g,box,items,marks){
  const [,,W,H]=box,pad=padOf(W),padY=padOf(H),parts=[];
  let fits=items.map(it=>fitType('big',it.text,H,W-2*pad,g.minFont,.45));
  const ms=f=>marks?Math.round(f.size*.85):0,itemW=f=>(marks?ms(f)+16:0)+f.width;
  const total=fits.reduce((s,f)=>s+itemW(f),0)+GAP*1.5*Math.max(0,fits.length-1);
  if(total<=W-2*pad){
    let x=pad+(W-2*pad-total)/2;
    fits.forEach((f,i)=>{const h=Math.round(f.size*1.15),y=(H-h)/2;
      if(marks)parts.push({id:'mark'+i,kind:'mark',box:[Math.round(x),Math.round(y+(h-ms(f))/2),ms(f),ms(f)]});
      parts.push(textPart('item'+i,f,x+(marks?ms(f)+16:0),y));x+=itemW(f)+GAP*1.5;});
    return {mode:'quote',dir:'row',box,refH:H,pad,padY,parts};
  }
  fits=items.map(it=>fitType('big',it.text,H,W-2*pad-(marks?Math.round(.85*.2*H)+16:0),g.minFont,.2));
  const rowsH=fits.reduce((s,f)=>s+Math.round(f.size*1.15),0)+INNER_GAP*(fits.length-1);let y=(H-rowsH)/2;
  fits.forEach((f,i)=>{const h=Math.round(f.size*1.15);
    if(marks)parts.push({id:'mark'+i,kind:'mark',box:[pad,Math.round(y+(h-ms(f))/2),ms(f),ms(f)]});
    parts.push(textPart('item'+i,f,pad+(marks?ms(f)+16:0),y));y+=h+INNER_GAP;});
  return {mode:'quote',dir:'col',box,refH:H,pad,padY,parts,overflowY:rowsH>H-2*padY};
}

// ---------- 色板：黑金为底，冰蓝/青绿/暖橙/淡紫按卡片语义轮换（2.1 半透明磨砂玻璃渐变，透出背景光感与人物景深） ----------
export const TONES={
 gold:{name:'gold',zh:'黑金',a:'#E8C27A',hi:'#F7E3B5',deep:'#A97F3E',glow:[232,194,122],text:'linear-gradient(180deg,#FFF7E3 0%,#F4DDAA 42%,#DDB672 74%,#A98048 100%)',card:['rgba(92,76,50,.56)','rgba(38,32,24,.48)','rgba(18,15,11,.64)']},
 ice:{name:'ice',zh:'冰蓝',a:'#8FC0F2',hi:'#E2EEFF',deep:'#3F6FA6',glow:[120,172,236],text:'linear-gradient(180deg,#FFFFFF 0%,#DCEAFF 40%,#9CC4F0 75%,#5F8FC6 100%)',card:['rgba(52,78,116,.56)','rgba(24,36,56,.48)','rgba(12,18,28,.64)']},
 teal:{name:'teal',zh:'青绿',a:'#6FD1BE',hi:'#D6F6EF',deep:'#2F8A7C',glow:[96,200,180],text:'linear-gradient(180deg,#F4FFFC 0%,#C9F1E8 42%,#7FD6C4 76%,#3E9C8C 100%)',card:['rgba(42,82,76,.56)','rgba(20,42,40,.48)','rgba(10,22,20,.64)']},
 ember:{name:'ember',zh:'暖橙',a:'#F0A46C',hi:'#FFE2CC',deep:'#B5612F',glow:[240,152,96],text:'linear-gradient(180deg,#FFF6EE 0%,#FFD9BC 40%,#F2A874 74%,#B8683A 100%)',card:['rgba(102,62,38,.56)','rgba(46,28,18,.48)','rgba(20,13,10,.64)']},
 violet:{name:'violet',zh:'淡紫',a:'#B7A4F2',hi:'#EEE8FF',deep:'#6C58B8',glow:[170,150,236],text:'linear-gradient(180deg,#FFFFFF 0%,#E6DEFF 40%,#B9A6F0 75%,#7A66C2 100%)',card:['rgba(68,56,106,.56)','rgba(32,26,54,.48)','rgba(16,14,28,.64)']},
};
const TONE_WORDS=[['ember',/首付|房价|月供|税|贷款|总价|预算|后悔|出手|成交|涨跌|赌|价格|多少钱/],['ice',/通勤|地铁|交通|分钟|公里|学区|学校|利率|数据|%|涨幅|地段|区位/],['teal',/物业|绿化|绿地|配套|公园|小区|电梯|楼道|环境|实地|楼宇|花园|社区/],['violet',/户型|面积|楼层|朝向|采光|装修|居住|客厅|卧室|格局|住的/]];
const ROTATE=['ice','teal','violet','gold','ember'];
export const toneOfText=(...texts)=>{const s=texts.filter(Boolean).join(' ');for(const [k,re] of TONE_WORDS)if(re.test(s))return k;return undefined;};
export const isTone=t=>!!TONES[t];
// 卡片/镜头色调：scene.tone 可手动指定；金句与真人包装=黑金，对照=冰蓝(以前)+黑金(现在)，数据卡默认冰蓝，实景重点默认青绿；
// 轮播内相邻两张不同色，同色时按 冰蓝→青绿→淡紫→黑金→暖橙 轮换。
export function slideTones(scene,slides,base){
  const out=[];let prev;
  for(const s of slides){let t=toneOfText(s.text,s.sourceText)||base;if(t===prev){let k=ROTATE.indexOf(t);do{k=(k+1)%ROTATE.length;}while(ROTATE[k]===prev);t=ROTATE[k];}out.push(t);prev=t;}
  return out;
}
export function sceneTone(scene){
  if(isTone(scene.tone))return scene.tone;
  const texts=[...(scene.items||[]).map(i=>i.text),scene.title,...(scene.items||[]).map(i=>i.sourceText),scene.sourceText];
  if(scene.overlay||scene.kind==='sticker')return 'gold';
  if(scene.kind==='compare')return 'duo';
  if(scene.kind==='type')return toneOfText(...texts)||'ice';
  if(scene.kind==='focus')return toneOfText(...texts)||'teal';
  return toneOfText(...texts)||(scene.kind==='band'?'teal':'ice');
}

// ---------- 人物窗时间线 ----------
export const fullWindow=(W=1080,H=1920)=>({kind:'full',box:[0,0,W,H,0],opacity:1});
export function samplePresenter(changes,t,canvas=[1080,1920]){
  let state=fullWindow(...canvas),active;
  for(const change of changes){
    if(t<change.start)break;
    if(t>=change.end){state=change.to;continue;}
    const p=SMOOTH((t-change.start)/(change.end-change.start));
    state={kind:change.to.kind,box:change.from.box.map((v,i)=>v+(change.to.box[i]-v)*p),opacity:change.from.opacity+(change.to.opacity-change.from.opacity)*p};
    active=change;
  }
  return {...state,active};
}
// 始终从当前实际矩形开始，只改变一个持续播放的视频层。统一 SMOOTH 缓动，位置/尺寸/圆角连续插值。
// 全屏→小窗：句尾前 0.3s 起缩、分界后 0.6s 停稳（话音落下时让位）；小窗→全屏：分界起 0.9s 放大（单帧边缘位移<画面长边10%）；
// 小窗→隐藏：分界前 0.45s 淡出、分界时消失；隐藏→小窗：分界起 0.45s 原位淡入（15fps 下也不跳帧）；片头直接开场，片尾不再起新缩放。
export const DOCK_KINDS=['circle','rect','pill','split'];
export function buildPresenterTimeline(requests,canvas=[1080,1920],openingFull=0){
  const changes=[];let previous=fullWindow(...canvas);
  for(const request of requests){
    const next=request.target;
    if(next.kind===previous.kind&&next.box.every((v,i)=>Math.abs(v-previous.box[i])<.5))continue;
    const toDock=DOCK_KINDS.includes(next.kind),fromDock=DOCK_KINDS.includes(previous.kind);
    const fromFull=previous.kind==='full'||previous.kind==='cutout',toFull=next.kind==='full'||next.kind==='cutout';
    const morph=(fromFull&&toDock)||(fromDock&&toFull);
    let start,end;
    if(fromFull&&toDock){start=request.at-.3;end=request.at+.6;}
    else if(toFull){start=request.at;end=request.at+(fromDock?.9:.45);}
    else if(next.kind==='hidden'){start=request.at-.45;end=request.at;}
    else if(previous.kind==='hidden'){start=request.at;end=request.at+.45;}
    else {start=request.at-.16;end=request.at+.56;}
    if(!openingFull&&request.at<=1e-3&&!changes.length){start=end=-1e-3;}// 片头第一镜直接以目标状态开场，不做无来源的缩放
    if(openingFull&&next.kind!=='full'&&start<openingFull){const dur=Math.max(.35,end-start);start=openingFull;end=start+dur;}
    const last=changes.at(-1);if(last&&start<last.end){const d=last.end-start;start+=d;end+=d;}
    let from=samplePresenter(changes,start,canvas),to={...next,box:[...next.box]};
    if(next.kind==='hidden')to={...to,box:[...from.box]};
    if(from.opacity<.001)from={...from,box:[...to.box]};
    changes.push({at:request.at,start,end,from,to,morph});previous=to;
  }
  return changes;
}
export const windowClass=k=>k==='full'||k==='cutout'?'full':k==='hidden'?'hidden':'small';

// ---------- 镜头模式、包络与时间窗 ----------
export const MAX_SLIDES=5;
function rawSlides(scene){
  const out=[],seen=new Set();
  const add=s=>{const k=s.video||s.image;if(!k||seen.has(k))return;seen.add(k);out.push(s);};
  (scene.items||[]).forEach((it,j)=>{if(it.image||it.video)add({...it,itemIndex:j});});
  (scene.slides||[]).forEach(s=>{if(s.image||s.video)add({...s});});
  return out;
}
export const OPENING_FULL_SECONDS=5;
export const GUIDED_VISUALS=['flow','merge','parallel','note','device','footage','kinetic','callout','stat','stamp','ledger','board','tags','ticker','combo','card-stream','chart'];
export const GUIDED_ANCHORS=['left','right','split','shoulder-left','shoulder-right','board','top'];
export const BOARD_THEMES=['gold','paper'];
export const BOARD_LAYOUTS=['steps','compare','funnel'];
export const CHART_KINDS=['trend','bars','cycle'];
export const PIP_KINDS=['circle','rect','pill','split','cutout','hidden'];
export const FOOTAGE_CAMERAS=['push','pull','track'];
export const NON_CARD_VISUALS=new Set(['kinetic','callout','stat','stamp','tags','ticker']);
export const BROLL_VISUALS=new Set(['footage','card-stream','board','chart']);
export const CARD_BOX_VISUALS=new Set(['parallel','ledger','flow','merge','note','device']);
const COMPACT_VISUALS=new Set(['note','kinetic','callout','stat','stamp','tags','ticker']);
export function guidedAnchor(scene){
  if(scene.visual==='board'||scene.visual==='card-stream'||scene.visual==='chart')return 'board';
  if(scene.visual==='footage')return 'left';
  if(GUIDED_ANCHORS.includes(scene.anchor))return scene.anchor;
  return 'left';
}
export function guidedBoxes(g,scene,faceBox){
  const v=scene.visual,a=guidedAnchor(scene),compact=COMPACT_VISUALS.has(v);
  if(g.aspect==='16:9'){
    const bw16=scene.pip==='split'?1268:scene.pip==='pill'?1368:1440;
    if(v==='board'||v==='chart')return [[86,116,bw16,748]];
    if(v==='card-stream')return [[86,128,bw16,730]];
    if(v==='footage')return [[82,580,540,256]];
    if(a==='split')return [[72,306,536,396],[1312,306,536,396]];
    if(a==='right')return [compact?[1308,356,540,320]:[1308,292,540,446]];
    if(a==='shoulder-right')return [[1316,220,520,296]];
    if(a==='shoulder-left')return [[84,220,520,296]];
    if(a==='top')return [[84,120,520,220]];
    return [compact?[72,360,544,312]:[72,292,544,446]];
  }
  if(g.style==='cinema'){
    if(scene.pip==='cutout')return [[56,198,968,560]];
    if(scene.pip==='hidden'&&!scene.overlay)return [[56,198,968,1184]];
    if(v==='board'||v==='chart'||v==='card-stream'||v==='footage'){
      if(scene.pip==='split')return [[56,670,968,712]];
      if(scene.pip==='pill')return [[56,566,968,816]];
      if(scene.pip==='rect')return [[56,550,968,832]];
      return [[56,446,968,936]];
    }
    if(a==='top')return [[56,188,968,236]];
    const fb=faceBox||g.faceBox;
    const minY=fb?fb[1]+fb[3]+52:1020;
    const y=Math.min(1134,Math.max(1032,minY)),h=Math.min(246,1380-y);
    if(a==='split')return [[56,y,468,h],[556,y,468,h]];
    return [[56,y,968,h]];
  }
  if(g.style==='xiaolin'){
    if(scene.pip==='cutout')return [[56,204,968,560]];
    if(v==='board'||v==='chart'||v==='card-stream'||v==='footage'){
      if(scene.pip==='split')return [[56,654,968,730]];
      return [[56,448,968,936]];
    }
    if(a==='top')return [[56,188,968,236]];
    const fb=faceBox||g.faceBox;
    const minY=fb?fb[1]+fb[3]+52:1020;
    const y=Math.min(1134,Math.max(1032,minY)),h=Math.min(246,1380-y);
    if(a==='split')return [[56,y,468,h],[556,y,468,h]];
    return [[56,y,968,h]];
  }
  if(v==='board'||v==='chart'||v==='card-stream'){
    if(scene.pip==='split')return [[68,660,812,688]];
    if(scene.pip==='rect')return [[68,536,812,812]];
    return [v==='card-stream'?[68,512,812,824]:[68,500,812,836]];
  }
  if(v==='footage')return [scene.pip==='split'?[68,1084,812,256]:[68,1072,812,266]];
  if(a==='top')return [[68,208,812,232]];
  const fb=faceBox||g.faceBox;
  const minY=fb?fb[1]+fb[3]+54:1010;
  if(a==='split'){
    const y=Math.min(1118,Math.max(1018,minY)),h=Math.min(256,1360-y);
    return [[68,y,396,h],[484,y,396,h]];
  }
  if(compact){
    const y=Math.min(1126,Math.max(1036,minY)),h=Math.min(236,1360-y);
    return [[68,y,812,h]];
  }
  const y=Math.min(1114,Math.max(1016,minY)),h=Math.min(254,1360-y);
  return [[68,y,812,h]];
}
export function guidedBox(g,scene,faceBox){
  return guidedBoxes(g,scene,faceBox)[0];
}
export function sceneMode(scene){
  if(scene.visual)return 'guided';
  if(scene.overlay||scene.kind==='sticker')return 'quote';
  if(scene.kind==='type')return 'data';
  if(scene.kind==='compare')return 'compare';
  if(scene.kind==='cards')return rawSlides(scene).length>=2?'carousel':'media';
  if(scene.kind==='band')return rawSlides(scene).length>=2?'tunnel':'media';
  return 'media';
}
const move=(box,p)=>p?[box[0]*p.scale+p.x,box[1]*p.scale+p.y,box[2]*p.scale,box[3]*p.scale]:box;
// 卡片动画包络：入场下移 enterDy、接力推移 relay、纵深/穿越缩放 DEPTH；轮播与隧道裁在主体框内。
export function sceneEnvelope(g,scene,faceBox){
  const mode=sceneMode(scene),boxes=[];
  if(mode==='guided'){
    return guidedBoxes(g,scene,faceBox).map(([x,y,w,h],idx)=>({name:idx?'动态图解右':'动态图解',static:[x,y,w,h],box:[x-14,y-14,w+28,h+36]}));
  }
  const head=scene.overlay?null:headingBox(g,scene);if(head)boxes.push({name:'标题',box:move(head,scene.placement),static:move(head,scene.placement)});
  const [x,y,w,h]=mode==='quote'?quoteBox(g,scene.overlay):mode==='carousel'?carouselBox(g).visible:g.hero;
  const ex=Math.max(scene.overlay?0:g.relay[0],w*DEPTH/2),top=Math.max(scene.overlay?0:g.relay[1],h*DEPTH/2),bottom=Math.max(scene.overlay?0:g.relay[1],g.enterDy,h*DEPTH/2);
  let env=move([x-ex,y-top,w+2*ex,h+top+bottom],scene.placement);
  if(mode==='carousel'){const a=Math.max(0,env[0]),b=Math.min(g.W,env[0]+env[2]);env=[a,env[1],b-a,env[3]];}// 画布外不可见，按画布裁切
  boxes.push({name:mode==='quote'?'金句卡':'大卡片',box:env,static:move([x,y,w,h],scene.placement)});
  return boxes;
}
export function presenterState(g,scene,faceBox){
  if(!scene||scene.overlay)return {kind:'full',box:[0,0,g.W,g.H,0],opacity:1};
  if(scene.pip==='cutout')return {kind:'cutout',box:[0,0,g.W,g.H,0],opacity:1};
  if(scene.pip==='hidden')return {kind:'hidden',box:[0,0,g.W,g.H,0],opacity:0,reason:'方案设为隐藏'};
  const d=g.dock[scene.pip]||g.dock.circle;
  let dx=d[0],dy=d[1];
  if(scene.pipDock==='top-left'&&g.aspect==='9:16'&&scene.pip!=='split'){dx=68;}
  const box=[scene.presenter?.x??dx,scene.presenter?.y??dy,d[2],d[3],d[4]];
  const env=sceneEnvelope(g,scene,faceBox);
  if(env.some(e=>overlaps(e.box,box,GAP)))return {kind:'hidden',box:[0,0,g.W,g.H,0],opacity:0,reason:'图文动画包络与人物窗不足24px'};
  if(g.platform.some(z=>overlaps(z,box)))return {kind:'hidden',box:[0,0,g.W,g.H,0],opacity:0,reason:'人物窗进入平台占用区'};
  return {kind:scene.pip,box,opacity:1};
}
export function planTiming(plan){
  const g=geomFor(plan.meta?.aspect,plan.meta?.style),scenes=plan.scenes||[],fps=plan.meta?.fps||30,canvas=[g.W,g.H],faceBox=plan.meta?.faceBox;
  const states=scenes.map(s=>presenterState(g,s,faceBox));
  const at=t=>scenes.findIndex(s=>t+.0001>=s.from&&t+.0001<s.to);
  const boundaries=[...new Set(scenes.flatMap(s=>[s.from,s.to]))].sort((a,b)=>a-b);
  const dur=plan.meta?.duration||Math.max(0,...scenes.map(s=>s.to));
  const requests=boundaries.filter(t=>t<dur-.05).map(t=>{const i=at(t);return {at:t,target:i<0?fullWindow(...canvas):states[i]};});
  const changes=buildPresenterTimeline(requests,canvas,plan.meta?.editorial==='guided'?OPENING_FULL_SECONDS:0);
  const changeAt=t=>changes.find(c=>Math.abs(c.at-t)<.001);
  const env=scenes.map(s=>sceneEnvelope(g,s,faceBox));
  const presBox=t=>{const s=samplePresenter(changes,t,canvas);return s.opacity>.02&&s.kind!=='cutout'?s.box:null;};
  const hits=(t,i)=>{const b=presBox(t);return !!b&&env[i].some(e=>overlaps(e.box,b,GAP));};
  // 接力：相邻、都不是真人包装、分界处人物窗不缩放。推移/纵深相邻交替；顺序交接（旧的先走完，新的再进），两张卡不同时出现。
  const relay=new Map();let last='depth';
  for(let i=1;i<scenes.length;i++){const a=scenes[i-1],b=scenes[i],c=changeAt(b.from);
    if(Math.abs(a.to-b.from)<.05&&!a.overlay&&!b.overlay&&!a.visual&&!b.visual&&!(c&&c.morph)){last=last==='push'?'depth':'push';relay.set(i,{style:last,at:b.from});}}
  const HALF=DUR.handoff/2,step=1/fps,out=[];
  scenes.forEach((s,i)=>{
    const rin=relay.get(i),rout=relay.get(i+1);
    let start=s.from,end=s.to;
    // 人物窗缩小让位：内容等人物窗让出包络+24px 后才进场（被让出的空间正好接住内容）。
    if(!s.overlay){const c=changeAt(s.from);if(c){let t=Math.max(s.from-.6,c.start);while(t<c.end+.5&&hits(t,i))t+=step;start=Math.max(start-(rin?0:.6),Math.min(t,s.to-.5));if(!rin)start=Math.max(start,t);}}
    if(!s.overlay&&!rin){let t=start;while(t<s.to-.5&&hits(t,i))t+=step;start=t;}
    // 人物窗放大：内容在人物窗碰到包络之前退场完毕。
    if(!s.overlay&&!rout){const c=changeAt(s.to);if(c){let t=c.start;while(t<c.end&&!hits(t,i))t+=step;end=Math.min(s.to+.3,t-step);}}
    // 真人全屏包装（金句卡）：人物窗放大停稳后再进场，缩小开始前先退场，不和缩放动作抢画面。
    if(s.overlay){const c=changeAt(s.from);if(c&&c.morph)start=Math.max(start,Math.min(c.end-.15,s.to-1));const d=changeAt(s.to);if(d&&d.morph)end=Math.max(start+.8,Math.min(end,d.start));}
    if(i>0&&out[i-1].end>start&&!rin&&env[i].some(e=>env[i-1].some(f=>overlaps(e.box,f.box,GAP))))start=out[i-1].end;
    const mode=sceneMode(s),lead=mode==='quote'?QUOTE.lead:.12;
    let items=(s.items||[]).map((it,j)=>Math.min(Math.max(it.at,start+lead+j*.12),Math.max(start,end-.4)));
    // 金句卡与首句几乎同时出现：首句比卡片晚时，卡片推迟到首句前 lead 秒进场
    if(mode==='quote'&&items.length&&items[0]>start+lead+1e-6){start=items[0]-lead;items=items.map((v,j)=>j===0?Math.max(v,start+lead):v);}
    let slides=[];
    if(mode==='carousel'||mode==='tunnel'||s.visual==='card-stream'){
      slides=rawSlides(s).map(sl=>({...sl,at:sl.itemIndex!==undefined?items[sl.itemIndex]:Math.max(start,sl.at??start+.25)})).sort((a,b)=>a.at-b.at).slice(0,MAX_SLIDES);
      if(slides[0])slides[0].at=Math.max(slides[0].at,start);
    }
    const base=sceneTone(s);
    const tones=slides.length?slideTones(s,slides,base==='duo'?'ice':base):[];
    // 数字落定期限：文字开始退场（接力交接或退场动画起点）；轮播/纵深/卡片流的每张以下一张开始切换为准。
    const countDeadline=rout?rout.at-HALF:end-DUR.exit,sd=mode==='tunnel'?DUR.tunnel:DUR.carousel;
    slides.forEach((sl,k)=>{sl.countDeadline=Math.min(countDeadline,slides[k+1]?slides[k+1].at-sd:Infinity);});
    out.push({i,scene:s,mode,marks:marksOf(s),state:states[i],relayIn:rin,relayOut:rout,start,end,items,slides,tone:base,slideTones:tones,env:env[i],countDeadline});
  });
  return {g,changes,scenes:out,canvas,fps,HALF,meta:plan.meta};
}
// 当前时刻的场景色调（背景光影随色调冷暖平滑过渡）
export function toneWeights(timing,t){
  const w={};const add=(k,v)=>{if(k==='duo'){add('ice',v/2);add('gold',v/2);return;}w[k]=(w[k]||0)+v;};
  let total=0;
  for(const s of timing.scenes){
    const a=SMOOTH((t-(s.scene.from-.6))/1.2),b=1-SMOOTH((t-(s.scene.to-.6))/1.2),v=Math.max(0,Math.min(a,b));
    if(v<=0)continue;total+=v;
    if(s.slideTones.length){const k=carouselIndexOf(s.slides.map(x=>x.at),t,s.mode==='tunnel'?DUR.tunnel:DUR.carousel),lo=Math.floor(k),f=k-lo;add(s.slideTones[lo],v*(1-f));if(f>0&&s.slideTones[lo+1])add(s.slideTones[lo+1],v*f);}
    else add(s.tone,v);
  }
  if(total<1)add('gold',1-total);
  return w;
}
export function toneGlowAt(timing,t){
  const w=toneWeights(timing,t);let r=0,gg=0,b=0,s=0;
  for(const [k,v] of Object.entries(w)){const c=TONES[k].glow;r+=c[0]*v;gg+=c[1]*v;b+=c[2]*v;s+=v;}
  return [Math.round(r/s),Math.round(gg/s),Math.round(b/s)];
}
export const carouselIndexOf=(ats,t,dur=DUR.carousel)=>{
  let k=0;for(let i=1;i<ats.length;i++)k+=SMOOTH((t-(ats[i]-dur))/dur);
  return Math.min(Math.max(0,k),Math.max(0,ats.length-1));
};
// 色彩多样性：按时长统计各色调占比（轮播按张均分，对照卡两色各半）。
export function toneShares(timing){
  const w={};let total=0;const add=(k,v)=>{if(k==='duo'){add('ice',v/2);add('gold',v/2);return;}w[k]=(w[k]||0)+v;total+=v;};
  for(const s of timing.scenes){const d=s.scene.to-s.scene.from;if(s.slideTones.length)s.slideTones.forEach(k=>add(k,d/s.slideTones.length));else add(s.tone,d);}
  return Object.fromEntries(Object.entries(w).map(([k,v])=>[k,v/Math.max(total,1e-6)]).sort((a,b)=>b[1]-a[1]));
}

// ---------- 版式汇总（每镜） ----------
export function sceneLayout(g,s,timing){
  const scene=s.scene;
  if(s.mode==='guided'){const box=guidedBox(g,scene);return {mode:'guided',box,refH:box[3],pad:0,padY:0,parts:[]};}
  if(s.mode==='quote')return quoteLayout(g,quoteBox(g,scene.overlay),scene.items||[],!!s.marks);
  if(s.mode==='data')return dataLayout(g,scene.items||[]);
  if(s.mode==='compare')return compareLayout(g,scene.items?.[0],scene.items?.[1],true);
  if(s.mode==='carousel'){const c=g.carousel;return {mode:'carousel',box:c.stage,card:[c.w,c.h],slides:s.slides.map(sl=>slideLayout(g,c.w,c.h,sl.text))};}
  if(s.mode==='tunnel'){const [,,w,h]=tunnelCard(g);return {mode:'tunnel',box:g.hero,card:[w,h],slides:s.slides.map(sl=>slideLayout(g,w,h,sl.text))};}
  const texts=(scene.items||[]).map(i=>i.text);
  const longest=texts.slice().sort((a,b)=>textWidth(b,1)-textWidth(a,1))[0];
  return mediaLayout(g,longest);
}

// ---------- 画面动作事件（音效对位用） ----------
export const negative=t=>!!t&&/不是|并非|别|不要|不能|没有/.test(t);
// 对错标记：金句贴纸按原文是否否定打勾/打叉；对照卡「以前」打叉、「现在」打勾。
export const marksOf=scene=>scene.kind==='sticker'?(scene.items||[]).map(it=>!negative(it.text||it.sourceText)):scene.kind==='compare'?(scene.items||[]).map((_,i)=>i===1):undefined;
export function motionEvents(timing){
  const ev=[],push=(t,type,label)=>ev.push({t:+t.toFixed(3),type,label});
  if(timing.meta?.intro?.from!==undefined)push(timing.meta.intro.from+.08,'quoteIn','片头主题入场');
  if(timing.meta?.followCta?.clickAt!==undefined)push(timing.meta.followCta.clickAt,'check','片头引导关注点击');
  for(const c of timing.changes)if(c.morph)push((c.start+c.end)/2,c.to.kind==='full'?'zoomIn':'zoomOut',c.to.kind==='full'?'人物放大':'人物缩小');
  for(const s of timing.scenes){
    const sc=s.scene,L=`镜头${s.i+1}`;
    if(s.mode==='guided'){
      const prev=timing.scenes[s.i-1]?.scene;
      if(sc.visual==='footage'){
        const chained=prev?.visual==='footage'&&Math.abs(prev.to-sc.from)<.12;
        push(sc.from+.08,chained?'relayPush':'relayDepth',`${L}实拍${chained?'切换':'切入'}`);
      }else if(sc.visual==='card-stream'){
        push(sc.from+.08,'relayDepth',`${L}图片卡片流切入`);
        s.slides.slice(1).forEach((sl,k)=>push(sl.at-DUR.carousel/2,'slide',`${L}卡片流第${k+2}张`));
      }else if(sc.visual==='board'||sc.visual==='chart'){
        push(sc.from+.08,'relayDepth',`${L}${sc.visual==='chart'?'财经图表':'全屏画布'}切入`);
      }else if(!NON_CARD_VISUALS.has(sc.visual)){
        push(s.start+.1,'cardIn',`${L}图解入场`);
      }
      s.items.forEach((t,i)=>{
        const text=sc.items[i].text,last=i===s.items.length-1;
        let evType='item';
        if(sc.visual==='merge'&&last)evType='quoteIn';
        else if((sc.visual==='note'||sc.visual==='kinetic'||sc.visual==='ticker')&&i===0)evType='quoteIn';
        else if(sc.visual==='stamp')evType=negative(text||sc.items[i].sourceText)?'strike':'check';
        else if((sc.visual==='flow'||sc.visual==='board'||sc.visual==='combo'||sc.visual==='chart')&&last&&s.items.length>=2)evType=negative(text||sc.items[i].sourceText)?'strike':'check';
        else if((sc.visual==='device'||sc.visual==='parallel'||sc.visual==='ledger'||sc.visual==='tags')&&i>=1)evType='slide';
        push(t+.06,evType,`${L}「${text}」出现`);
        if((sc.visual==='stat'||sc.visual==='combo'||sc.visual==='chart')&&isCounted(text)){
          const w=countWindow(t+.08,s.countDeadline);
          if(w.dur>0)push(w.end,'countEnd',`${L}「${text}」计数落定`);
        }
      });
      continue;
    }
    if(s.relayIn)push(s.relayIn.at,s.relayIn.style==='push'?'relayPush':'relayDepth',`${L}接力${s.relayIn.style==='push'?'推移':'纵深'}`);
    else push(s.start+(s.mode==='quote'?.1:.2),sc.overlay||s.mode==='quote'?'quoteIn':'cardIn',`${L}${s.mode==='quote'?'金句卡':'大卡'}入场`);
    if(!s.relayOut)push(s.end-DUR.exit/2,'cardOut',`${L}退场`);
    if(s.mode==='carousel'||s.mode==='tunnel')s.slides.slice(1).forEach((sl,k)=>push(sl.at-(s.mode==='tunnel'?DUR.tunnel:DUR.carousel)/2,s.mode==='tunnel'?'tunnelPush':'slide',`${L}第${k+2}张`));
    (sc.items||[]).forEach((it,j)=>{
      const t=s.items[j];
      if(isCounted(it.text)){const sl=s.slides.find(x=>x.text===it.text),w=countWindow(sl?sl.at+.08:t,sl?sl.countDeadline:s.countDeadline);if(w.dur>0)push(w.end,'countEnd',`${L}「${it.text}」计数落定`);}
      if(s.mode==='compare'&&j===1){push(t+.3,'strike',`${L}旧观点划掉`);push(t+.65,'check',`${L}新观点打勾`);}
      const m=s.marks;if(s.mode==='quote'&&m&&m[j]!==undefined)push(t+QUOTE.markDelay+.1,m[j]?'check':'strike',`${L}「${it.text}」${m[j]?'打勾':'打叉'}`);
      if(s.mode==='data'||s.mode==='media')push(t+.05,'item',`${L}「${it.text}」出现`);
    });
  }
  return ev.sort((a,b)=>a.t-b.t);
}

// ── 包装不复述字幕（通用、错误级）──────────────────────────────
// 卡片/MG 上的文字（title、accent、子项、summary、轮播 slides）与它显示期间的字幕、以及前后各 ECHO.adjacent 句相比：
// 去掉空格和标点后，有连续 ≥ ECHO.minRun 个相同字，或卡片文字整体就是字幕的子串，都判为复述。
// 卡片文字应补充或升华字幕（提炼观点词、换个角度、给出结论），不照抄原句。
// 白名单 ECHO.dataLabel：纯「数字 + 单位」的数据标签（如 40分钟内、三成、120㎡）。理由：数字是事实，换说法会改变或模糊事实；
// 卡片把关键数据单独放大正是为了让观众记住准确数值，属于强调而不是复述。只允许纯数据，带其他字（如「准备三成」）不在白名单内。
export const ECHO={
  minRun:4,
  adjacent:1,
  dataLabel:/^[约近超仅]?[\d零一二两三四五六七八九十百千万半.]+(?:%|％|成|折|倍|万|亿|元|分钟|小时|天|个月|月|年|平米|平|㎡|米|公里|站|号线|层|室|厅|套|户)?(?:内|以内|以上|以下|左右|起)?$/,
};
const echoNorm=t=>String(t||'').replace(/[\s\p{P}\p{S}]/gu,'');
// 最长公共连续子串长度
export function longestRun(a,b){
  a=echoNorm(a);b=echoNorm(b);let best=0;const prev=new Array(b.length+1).fill(0);
  for(let i=1;i<=a.length;i++){let diag=0;for(let j=1;j<=b.length;j++){const tmp=prev[j];prev[j]=a[i-1]===b[j-1]?diag+1:0;if(prev[j]>best)best=prev[j];diag=tmp;}}
  return best;
}
export const isDataLabel=t=>ECHO.dataLabel.test(echoNorm(t));
// 同一文字与一句字幕是否构成复述；返回原因或 null
export function echoReason(text,caption){
  const a=echoNorm(text),b=echoNorm(caption);if(!a||!b||isDataLabel(a))return null;
  if(b.includes(a))return `整体是字幕的子串`;
  const run=longestRun(a,b);if(run>=ECHO.minRun)return `与字幕连续${run}字相同`;
  return null;
}
// 显示窗口 [from,to] 内的字幕，加前后各 adjacent 句
export function captionsAround(captions,from,to,adjacent=ECHO.adjacent){
  const idx=(captions||[]).map((c,i)=>c.end>from&&c.start<to?i:-1).filter(i=>i>=0);
  if(!idx.length){const after=(captions||[]).findIndex(c=>c.start>=to);const i=after<0?captions.length:after;idx.push(i-1,i);}
  const lo=Math.max(0,Math.min(...idx)-adjacent),hi=Math.min(captions.length-1,Math.max(...idx)+adjacent);
  return captions.slice(lo,hi+1);
}
// 全片扫描：每段卡片文字 × 周边字幕
export function echoIssues(plan){
  const out=[],caps=plan.captions||[];
  for(const [i,s] of (plan.scenes||[]).entries()){
    const texts=[['标题',s.title,s.from],['重点',s.accent,s.from],...(s.items||[]).map((x,k)=>[`子项${k+1}`,x.text,x.at??s.from]),...(s.items||[]).map((x,k)=>[`子项${k+1}角标`,x.label||(s.kind==='compare'?COMPARE_LABELS[k]:undefined),x.at??s.from]),...(s.summary?[['结论',s.summary.text,s.summary.at??s.from]]:[]),...(s.slides||[]).map((x,k)=>[`轮播第${k+1}张`,x.text,x.at??s.from])];
    for(const [where,text,from] of texts){
      if(!text)continue;
      for(const c of captionsAround(caps,from,s.to)){const why=echoReason(text,c.text);if(why){out.push({scene:i,where,text,caption:c.text,why});break;}}
    }
  }
  return out;
}

// ── 2.1 逐句 MG 覆盖率与节奏多样性检查（guided 模式）────────────────
// 目标：每句台词都有对应的 MG 动画或实景/画布推进（不全是方框卡片，可以是文字、标签、图标、数字、组合动画或 B-roll），
// 避免大段干念空屏或连续多个厚重卡片堆砌。
export function guidedRhythmReport(plan){
  const caps=plan.captions||[],scenes=plan.scenes||[];
  const uncovered=[];
  const triggers=[];
  for(const s of scenes){
    triggers.push(s.from);
    for(const it of s.items||[])if(Number.isFinite(it.at))triggers.push(it.at);
    for(const sl of s.slides||[])if(Number.isFinite(sl.at))triggers.push(sl.at);
  }
  for(const [i,c] of caps.entries()){
    const mid=(c.start+c.end)/2;
    const inScene=scenes.some(s=>s.from<=mid+.15&&s.to>=mid-.15);
    const hasTrigger=triggers.some(t=>t>=c.start-.55&&t<=c.end+.35);
    if(!inScene||!hasTrigger){
      uncovered.push({index:i,start:c.start,end:c.end,text:c.text,reason:!inScene?'该句期间无镜头覆盖':'该句缺少独立 MG/素材触发节点'});
    }
  }
  let maxCardRun=0,curCardRun=0;
  for(const s of scenes){
    if(CARD_BOX_VISUALS.has(s.visual)){curCardRun++;if(curCardRun>maxCardRun)maxCardRun=curCardRun;}
    else curCardRun=0;
  }
  const nonCardCount=scenes.filter(s=>NON_CARD_VISUALS.has(s.visual)||s.visual==='combo').length;
  const brollCount=scenes.filter(s=>BROLL_VISUALS.has(s.visual)).length;
  const coverage=caps.length?(caps.length-uncovered.length)/caps.length:1;
  return {totalCaptions:caps.length,coveredCaptions:caps.length-uncovered.length,coverage,uncovered,maxCardRun,nonCardCount,brollCount};
}
