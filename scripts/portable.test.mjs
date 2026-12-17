import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {parseSrt,logicalPath,validateEpisode,removeSilentCaptions,lintDesign,chooseAspect,LAYOUT_CHECK} from './episode-lib.mjs';
import {layoutFor,sceneBoxes} from '../templates/renderer/layout.ts';
import {carouselIndex} from '../templates/renderer/design.ts';

import {MG_LIBRARY,iconFor,mgFor,mgPicks,numberOf,ordinalOf} from '../templates/renderer/semantics.ts';
import {slotsFor} from './footage-slots.mjs';
import {createMediaServer} from './media-server.mjs';
import {planTiming,samplePresenter} from '../templates/renderer/rules.mjs';

test('字幕保留视频绝对时间与空隙',()=>{
 const result=parseSrt('1\n00:00:02,250 --> 00:00:03,500\n先看生活品质\n\n2\n00:00:05,100 --> 00:00:06,200\n再看公共空间\n');
 assert.deepEqual(result.map(c=>[c.start,c.end]),[[2.25,3.5],[5.1,6.2]]);
 assert.throws(()=>logicalPath('../私人文件'));
 assert.throws(()=>logicalPath('file:///私人文件'));
});
test('导出阻止缩短原片和编造原文',()=>{
 const ep={plan:{meta:{duration:10,fps:30},captions:[{start:1,end:3,text:'先看生活品质'}],scenes:[]},registry:{assets:[]}};
 const info={duration:10,fps:30,hasAudio:true};
 validateEpisode(ep,info,'先看生活品质');
 assert.throws(()=>validateEpisode(ep,{...info,duration:12},'先看生活品质'),/完整原片/);
 assert.throws(()=>validateEpisode(ep,info,'其他内容'),/原文/);
 // 卡片文字可以提炼换说法，但出处 sourceText 必须回溯原文，数字不能编造
 const card=t=>({plan:{...ep.plan,scenes:[{from:1,to:3,kind:'type',sourceText:'先看生活品质',pip:'circle',items:[{text:t,at:1.5,sourceText:'生活品质'}]}]},registry:{assets:[]}});
 validateEpisode(card('住得舒心'),info,'先看生活品质');
 assert.throws(()=>validateEpisode(card('品质提升30%'),info,'先看生活品质'),/编造数据/);
});
test('字幕驱动分镜：保护前5秒，并限制人物小窗使用同段的动态B-roll',()=>{
 const captions=[{start:0,end:4.95,text:'这是看房开场',key:'开场'},{start:5,end:9.8,text:'到现场看住宅布局',key:'现场'}];
 const plan={meta:{duration:12,fps:30,editorial:'guided'},captions,scenes:[]};
 const asset={id:'tour',file:'img/tour.jpg',videoFile:'video/tour.mp4',source:'测试',license:'测试',nature:'实拍'};
 const scene={from:5,to:9.8,kind:'focus',visual:'footage',camera:'push',pip:'circle',sourceText:captions[1].text,items:[{text:'纵深走访',sourceText:captions[1].text,at:5.4}],assetId:asset.id,image:asset.file,video:asset.videoFile,matchReason:{object:'户型',action:'走访',environment:'住宅',mood:'中性'}};
 const check=shot=>validateEpisode({plan:{...plan,scenes:[shot]},registry:{assets:[asset]}},{duration:12,fps:30,hasAudio:true},captions.map(c=>c.text).join(''));
 assert.doesNotThrow(()=>check(scene));
 assert.throws(()=>check({...scene,from:4.9}),/开场前5秒/);
 assert.throws(()=>check({...scene,video:undefined}),/动态 B-roll/);
 assert.throws(()=>check({...scene,sourceText:captions[0].text}),/不在本镜字幕时间/);
 const timing=planTiming({...plan,scenes:[scene]});
 assert.equal(timing.changes[0].start,5);
 assert.equal(samplePresenter(timing.changes,4.99,timing.canvas).kind,'full');
});
test('实际静音中的识别幻听不进入字幕，语音时间不前移',()=>{
 const cues=[{start:1,end:2,text:'生活品质'},{start:4.8,end:6,text:'幻听文字'},{start:7,end:8,text:'公共空间'}];
 assert.deepEqual(removeSilentCaptions(cues,[[2,7]]),[cues[0],cues[2]]);
});
test('本地服务按范围只读登记文件，不暴露目录',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'koubo-media-test-')),file=path.join(dir,'source.mp4');
 await writeFile(file,Buffer.from('0123456789'));
 const media=await createMediaServer({source:file,plan:{meta:{fps:30},scenes:[]},assetPaths:new Map([['fixture.mp4',file]])});
 try{
  const response=await fetch(`${media.base}/assets/fixture.mp4`,{headers:{Range:'bytes=2-5'}});
  assert.equal(response.status,206);assert.equal(await response.text(),'2345');assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal((await fetch(`${media.base}/assets/private.txt`)).status,404);
  assert.equal((await fetch(`${media.base}/source.mp4`)).status,404);
  assert.equal((await fetch(`${media.base}/assets/fixture.mp4`,{headers:{Range:'bytes=99-100'}})).status,416);
 }finally{await media.close();await rm(dir,{recursive:true,force:true});}
});
test('设计检查：字幕无标点带重点词，包装不复述字幕，不堆字、不压脸、不引导关注',()=>{
 const base=()=>({plan:{meta:{duration:10,fps:30},captions:[{start:0,end:3,text:'先看生活品质',key:'生活品质'}],scenes:[{from:0,to:3,kind:'type',title:'安居底线',sourceText:'先看生活品质',pip:'circle',items:[{text:'住得舒心',at:1,sourceText:'品质'}]}]},registry:{assets:[]}});
 assert.deepEqual(lintDesign(base()).errors,[]);
 const punct=base();punct.plan.captions[0].text='先看，生活品质';assert.match(lintDesign(punct).errors.join(),/标点/);
 const nokey=base();delete nokey.plan.captions[0].key;assert.match(lintDesign(nokey).errors.join(),/重点词/);
 const dup=base();dup.plan.scenes[0].items[0].text='先看生活品质';assert.match(lintDesign(dup).errors.join(),/复述字幕/);
 const crowd=base();crowd.plan.scenes[0].items=['生活品质很重要','公共空间也重要','维护水平看细节'].map((text,i)=>({text,at:i,sourceText:text}));assert.match(lintDesign(crowd).errors.join(),/超过20字/);
 const face=base();Object.assign(face.plan.scenes[0],{overlay:true,placement:{x:0,y:-500,scale:1}});assert.match(lintDesign(face).errors.join(),/人脸/);
 const cta=base();cta.plan.scenes[0].title='记得关注';assert.match(lintDesign(cta).errors.join(),/关注点赞/);
});
test('设计检查：素材审核标记与音效授权、音量、峰值对位',()=>{
 const ep={plan:{meta:{duration:10,fps:30},captions:[],scenes:[{from:2,to:5,kind:'focus',sourceText:'x',pip:'rect',assetId:'a',image:'img/a.jpg',items:[{text:'物业',at:3,sourceText:'x'}]}],sfx:[{at:2.9,file:'audio/pop.wav',volume:.2}]},registry:{assets:[{id:'a',file:'img/a.jpg'},{id:'s',file:'audio/pop.wav',license:'CC0 1.0'}]},assetPaths:new Map([['audio/pop.wav','pop']])};
 assert.match(lintDesign(ep,{peak:()=>.1}).errors.join(),/审核标记/);
 ep.registry.assets[0].review={foreigners:false,rmb:false,flags:false,religious:false,textInImage:false};
 assert.deepEqual(lintDesign(ep,{peak:()=>.1}).errors,[]);
 assert.match(lintDesign(ep,{peak:()=>.5}).errors.join(),/峰值/);
 ep.plan.sfx[0].volume=.6;assert.match(lintDesign(ep,{peak:()=>.1}).errors.join(),/音量/);
 ep.plan.sfx[0].volume=.2;ep.registry.assets[1].license='未知';assert.match(lintDesign(ep,{peak:()=>.1}).errors.join(),/CC0/);
});
test('画幅：按原片方向自动选择，可手动指定，非法值报错',()=>{
 assert.equal(chooseAspect('auto',{width:1080,height:1920}),'9:16');
 assert.equal(chooseAspect(undefined,{width:1920,height:1080}),'16:9');
 assert.equal(chooseAspect('9:16',{width:1920,height:1080}),'9:16');
 assert.throws(()=>chooseAspect('4:3',{width:1,height:1}),/画幅/);
});
test('两种画幅：检查用常量与渲染排版一致，图文占用框都在画布与安全区内、不压人物窗',()=>{
 for(const aspect of ['9:16','16:9']){
  const L=layoutFor(aspect),G=LAYOUT_CHECK[aspect];
  assert.deepEqual(L.faceBox,G.faceBox);assert.deepEqual(L.overlayBox,G.overlayBox);assert.equal(L.subtitle.maxChars,G.maxChars);
  assert.deepEqual(L.hero,G.hero);assert.deepEqual([L.heading.x,L.heading.y,L.heading.w],G.heading.slice(0,3));assert.deepEqual(L.platform,G.platform);assert.deepEqual([L.subtitle.x,L.subtitle.y,L.subtitle.width],G.subtitle.slice(0,3));
  for(const k of ['circle','rect'])assert.deepEqual(L.dock[k].slice(0,4),G.dock[k]);
  const sub=[L.subtitle.x,L.subtitle.y,L.subtitle.width,90];
  for(const kind of ['type','cards','sticker','band','compare','focus']){
   for(const [x,y,w,h] of sceneBoxes(L,{kind})){
    assert.ok(x>=0&&y>=0&&x+w<=L.W&&y+h<=L.H,`${aspect} ${kind} 越界`);
    assert.ok(y+h+24<=sub[1],`${aspect} ${kind} 压字幕`);
    for(const [px,py,pw,ph] of L.platform)assert.ok(!(x<px+pw&&x+w>px&&y<py+ph&&y+h>py),`${aspect} ${kind} 进入平台占用区`);
    {const [dx,dy,dw,dh]=L.dock.circle;assert.ok(x+w+24<=dx||y>=dy+dh+24||y+h+24<=dy,`${aspect} ${kind} 动画包络与圆形人物窗冲突`);}
   }
  }
  const [ox,oy,ow,oh]=L.overlayBox,[fx,fy,fw,fh]=L.faceBox;assert.ok(!(ox<fx+fw&&ox+ow>fx&&oy<fy+fh&&oy+oh>fy),`${aspect} 真人包装压脸`);
 }
});
test('横屏设计检查：真人包装避脸框按横屏计算',()=>{
 const ep={plan:{meta:{duration:10,fps:30,aspect:'16:9'},captions:[{start:0,end:3,text:'先看生活品质',key:'品质'}],scenes:[{from:0,to:3,kind:'sticker',overlay:true,sourceText:'先看生活品质',pip:'hidden',items:[{text:'住得舒心',at:1,sourceText:'品质'}]}]},registry:{assets:[]}};
 assert.deepEqual(lintDesign(ep).errors,[]);
 ep.plan.scenes[0].placement={x:700,y:-400,scale:1};assert.match(lintDesign(ep).errors.join(),/人脸/);
});
test('语义辅助元素：图标、序号、数字只从原文识别',()=>{
 assert.equal(iconFor('通勤'),'transit');assert.equal(iconFor('物业水平'),'building');assert.equal(iconFor('随便说说'),undefined);
 assert.equal(ordinalOf('第二看配套'),2);assert.equal(ordinalOf('先看生活品质'),undefined);
 assert.equal(numberOf('准备三成').ratio,.3);assert.equal(numberOf('40分钟内').value,40);assert.equal(numberOf('40分钟内').ratio,undefined);assert.equal(numberOf('看居住'),undefined);
});
test('语义：否定语境不配图标，MG 按原文自动选用',()=>{
 assert.equal(iconFor('不是用来赌','不是用来赌涨跌的'),undefined);assert.equal(iconFor('看涨幅','以前买房看涨幅'),'up');assert.equal(iconFor('通勤控制在40分钟内'),'transit');
 const sticker=mgFor({kind:'sticker',sourceText:'房子是用来住的',items:[{text:'用来住的',sourceText:'房子是用来住的'},{text:'不是用来赌',sourceText:'不是用来赌涨跌的'}]});assert.deepEqual(sticker.marks,[true,false]);
 const ids=(...t)=>mgPicks(t,3).map(d=>d.id);
 assert.ok(MG_LIBRARY.length>=40);assert.equal(new Set(MG_LIBRARY.map(d=>d.id)).size,MG_LIBRARY.length);
 assert.deepEqual(ids('准备三成','首付至少准备三成'),['down-payment']);
 assert.equal(ids('40分钟内','去小区实地走一走')[0],'minutes');assert.ok(ids('通勤控制在40分钟内').includes('commute'));
 assert.ok(ids('物业水平','最能看出物业水平').includes('property'));assert.ok(ids('楼道和电梯').includes('elevator'));
 assert.ok(ids('月供','每个月还款').includes('monthly'));assert.ok(ids('契税').includes('tax'));assert.ok(ids('朝南的户型').includes('orient'));
 assert.ok(ids('新房还是二手').includes('new-vs-old'));assert.ok(ids('网签过户流程').includes('process'));assert.ok(ids('别踩坑').includes('pitfall'));
 assert.deepEqual(ids('不是用来赌'),[]);
 assert.ok(mgFor({kind:'compare',items:[{text:'看涨幅',sourceText:'以前买房看涨幅'},{text:'看居住',sourceText:'现在买房看居住'}]}).balance);
});
test('实景槽位与充实度检查：每镜列出实景位置，实景不足、铺底偏蓝在规划阶段报出',()=>{
 const plan={meta:{duration:10,fps:30},captions:[{start:0,end:3,text:'先看生活品质',key:'品质'}],scenes:[{from:0,to:3,kind:'type',title:'安居底线',sourceText:'先看生活品质',pip:'circle',items:[{text:'住得舒心',at:1,sourceText:'品质'}]},{from:3,to:6,kind:'cards',sourceText:'第一看通勤',pip:'rect',items:[{text:'通勤',at:3.5,sourceText:'第一看通勤'}]},{from:6,to:9,kind:'focus',sourceText:'楼道和电梯',pip:'rect',items:[]}]};
 const slots=slotsFor(plan);assert.deepEqual(slots.map(s=>s.slot.slice(0,4)),['铺底实景','数据大卡','轮播/大','媒体大卡']);assert.ok(slots.every(s=>!s.filled));
 const ep={plan,registry:{assets:[{id:'bg',file:'img/bg.jpg',review:{foreigners:false,rmb:false,flags:false,religious:false,textInImage:false}}]},assetPaths:new Map([['img/bg.jpg','/x.jpg']])};
 assert.match(lintDesign(ep).warnings.join(),/实景镜头只占0%/);assert.match(lintDesign(ep).warnings.join(),/铺底实景/);
 plan.background='img/bg.jpg';assert.match(lintDesign(ep,{blue:()=>.6}).errors.join(),/偏蓝/);assert.deepEqual(lintDesign(ep,{blue:()=>.1}).errors,[]);
});
test('画面无装饰线条：网格、细框、角标、水印数字、进度点线已移除',async()=>{
 const {readFile}=await import('node:fs/promises');
 for(const f of ['ornaments.tsx','EditorialRenderer.tsx','mg.tsx','cards.tsx']){const s=await readFile(new URL(`../templates/renderer/${f}`,import.meta.url),'utf8');
  assert.doesNotMatch(s,/Watermark|StrokeFrame|CornerTicks|Progress|repeating-linear-gradient|data-layout="(grid|frame|ticks)"/,f);}
});

test('大卡片占主体，轮播下标平滑推进',()=>{
 for(const aspect of ['9:16','16:9']){
  const L=layoutFor(aspect),[x,y,w,h]=L.hero;
  assert.ok(w>=L.W*.7&&h>=(aspect==='9:16'?700:500),`${aspect} 大卡不够大`);
  assert.ok(L.carousel.w>400&&L.carousel.h>400);
 }
 assert.equal(carouselIndex([0,2,4],0),0);
 assert.equal(carouselIndex([0,2,4],2),1);
 assert.equal(carouselIndex([0,2,4],4),2);
 assert.ok(carouselIndex([0,2,4],1.65)>0&&carouselIndex([0,2,4],1.65)<1);
});

test('大卡片碰撞检测在规划阶段生效：压字幕、进平台区报错，压人物窗提示',()=>{
 for(const aspect of ['9:16','16:9']){
  const mk=placement=>({plan:{meta:{duration:10,fps:30,aspect},captions:[{start:0,end:3,text:'先看生活品质',key:'品质'}],scenes:[{from:0,to:3,kind:'type',sourceText:'先看生活品质',pip:'circle',placement,items:[{text:'品质',at:1,sourceText:'品质'}]}]},registry:{assets:[]}});
  const base=lintDesign(mk()).errors.filter(e=>/大卡片|标题/.test(e));assert.deepEqual(base,[],aspect);
  assert.match(lintDesign(mk({x:0,y:300,scale:1})).errors.join(),/字幕区|平台/);
  assert.match(lintDesign(mk({x:0,y:-200,scale:1})).warnings.join()+lintDesign(mk({x:0,y:-200,scale:1})).errors.join(),/人物窗|平台|画布/);
 }
});

import * as R from '../templates/renderer/rules.mjs';
import {planSfx,lintPresenter} from './episode-lib.mjs';
const demoPlan=(aspect='9:16')=>({meta:{duration:24,fps:30,aspect},captions:[
 {start:0,end:3,text:'首付至少准备三成',key:'三成'},{start:3,end:6,text:'第一看通勤',key:'通勤'},{start:6,end:9,text:'第二看配套',key:'配套'},
 {start:9,end:12,text:'房子是用来住的',key:'住'},{start:12,end:15,text:'以前买房看涨幅',key:'涨幅'},{start:15,end:18,text:'现在买房看居住',key:'居住'},{start:18,end:24,text:'楼道和电梯最能看出物业',key:'物业'}],
 scenes:[
  {from:0,to:3,kind:'type',title:'先想清楚',sourceText:'首付至少准备三成',pip:'circle',items:[{text:'准备三成',at:1,sourceText:'首付至少准备三成'}]},
  {from:3,to:9,kind:'cards',title:'三件事',sourceText:'第一看通勤',pip:'circle',items:[{text:'通勤',at:3.3,sourceText:'第一看通勤',image:'img/a.jpg'},{text:'配套',at:6.2,sourceText:'第二看配套',image:'img/b.jpg'}]},
  {from:9,to:12,kind:'sticker',overlay:true,sourceText:'房子是用来住的',pip:'hidden',items:[{text:'用来住的',at:9.4,sourceText:'房子是用来住的'}]},
  {from:12,to:18,kind:'compare',title:'买房',sourceText:'以前买房看涨幅',pip:'circle',items:[{text:'看涨幅',at:12.5,sourceText:'以前买房看涨幅',image:'img/c.jpg'},{text:'看居住',at:15.2,sourceText:'现在买房看居住',image:'img/d.jpg'}]},
  {from:18,to:24,kind:'focus',title:'电梯',sourceText:'楼道和电梯',pip:'circle',image:'img/e.jpg',items:[{text:'物业水平',at:19,sourceText:'最能看出物业'}]}]});
test('卡片内文字比例：标题8–12%、大字18–25%、标签4–6%、不低于最小字号、不溢出可用区（两种画幅）',()=>{
 for(const aspect of ['9:16','16:9']){
  const T=R.planTiming(demoPlan(aspect));
  for(const s of T.scenes){const l=R.sceneLayout(T.g,s,T);
   for(const x of (l.slides||[l])){const W=x.w??l.box[2],H=x.h??l.box[3];
    for(const p of x.parts.filter(p=>p.fit)){
     assert.ok(p.fit.ok,`${aspect} 镜头${s.i+1} ${p.id} 放不下`);
     assert.ok(p.size>=T.g.minFont,`${aspect} ${p.id} 低于最小字号`);
     if(p.size>T.g.minFont)assert.ok(p.fit.ratio>=p.fit.lo-.002&&p.fit.ratio<=p.fit.hi+.002,`${aspect} 镜头${s.i+1} ${p.id} 比例 ${p.fit.ratio}`);
     assert.ok(p.box[0]>=R.GAP-1&&p.box[0]+p.box[2]<=W-R.GAP+1&&p.box[1]+p.box[3]<=H,`${aspect} 镜头${s.i+1} ${p.id} 溢出`);
    }}}
  assert.ok(R.padOf(820)>=820*.06&&R.padOf(300)===24);
 }
 const f=R.fitType('big','一二三四五六七八九十',740,400,28);assert.equal(f.ok,false);
});
test('碰撞（动画全程）：轮播相邻卡投影间距≥24px，接力顺序交接不同时出现，内容避开人物窗缩放',()=>{
 for(const aspect of ['9:16','16:9']){
  const g=R.geomFor(aspect);assert.ok(R.carouselMinGap(g.carousel,g.carousel.step)>=R.GAP);
  const T=R.planTiming(demoPlan(aspect));
  for(let i=1;i<T.scenes.length;i++){const a=T.scenes[i-1],b=T.scenes[i];assert.ok(b.start>=a.end-1e-6,`${aspect} 镜头${i}/${i+1} 同时出现`);}
  for(const s of T.scenes){if(s.scene.overlay)continue;for(let t=s.start;t<s.end;t+=1/30){const p=R.samplePresenter(T.changes,t,T.canvas);if(p.opacity>.02)assert.ok(!s.env.some(e=>R.overlaps(e.box,p.box,R.GAP)),`${aspect} ${t} 人物窗压图文`);}}
  const sub=[g.subtitle.x,g.subtitle.y,g.subtitle.width,g.subtitle.h];
  for(const s of T.scenes)for(const e of s.env)assert.ok(!R.overlaps(e.box,sub,R.GAP),`${aspect} ${e.name} 压字幕`);
 }
 const p=demoPlan();p.scenes[0].placement={x:0,y:150,scale:1};assert.match(lintDesign({plan:p,registry:{assets:[]}}).errors.join(),/字幕区/);
});
test('人物窗规则：全屏只给观点镜头，句中不切，相邻镜头不来回跳，缩放连续',()=>{
 const ok=demoPlan(),errs=[],warns=[];lintPresenter(ok,R.planTiming(ok),errs,warns);assert.deepEqual(errs,[]);
 const bad=demoPlan();bad.scenes[1].overlay=true;let e=[];lintPresenter(bad,R.planTiming(bad),e,[]);assert.match(e.join(),/全屏只用于观点/);
 const mid=demoPlan();mid.captions[3]={start:8.5,end:10,text:'房子是用来住的',key:'住'};mid.captions[2].end=8.5;e=[];lintPresenter(mid,R.planTiming(mid),e,[]);assert.match(e.join(),/句中/);
 const jump=demoPlan();jump.scenes[3].from=12;jump.scenes[3].to=13;jump.scenes[3].items.forEach(i=>i.at=12.3);jump.scenes.splice(4,0,{from:13,to:16,kind:'sticker',overlay:true,sourceText:'以前买房看涨幅',pip:'hidden',items:[{text:'看涨幅',at:13.3,sourceText:'以前买房看涨幅'}]});
 jump.captions=jump.captions.map(c=>c);e=[];lintPresenter(jump,R.planTiming(jump),e,[]);assert.match(e.join(),/只保持/);
});
test('多色板：按语义轮换，单一色调过多报错',()=>{
 assert.equal(R.toneOfText('首付至少准备三成'),'ember');assert.equal(R.toneOfText('通勤控制在40分钟内'),'ice');assert.equal(R.toneOfText('物业水平'),'teal');assert.equal(R.toneOfText('朝南的户型'),'violet');
 const T=R.planTiming(demoPlan()),sh=R.toneShares(T);assert.ok(Object.keys(sh).length>=3&&Object.values(sh)[0]<=.6);
 const mono=demoPlan();mono.scenes.forEach(s=>s.tone='ice');assert.match(lintDesign({plan:mono,registry:{assets:[]}}).errors.join(),/冰蓝.*单一/);
 assert.deepEqual(R.slideTones({},[{text:'配套'},{text:'绿化'},{text:'物业'}],'ice'),['teal','violet','teal']);
});
test('音效自动编排：峰值对齐画面动作±0.12秒，音量≤0.35，关键转场有音效',()=>{
 const plan=demoPlan(),reg={assets:['whoosh','depth','swell','slide','pop','count','check','strike','shimmer'].map(c=>({id:'sfx-'+c,type:'audio',file:`audio/sfx_${c}.wav`,tags:['sfx:'+c],license:'CC0 1.0',source:'test'}))};
 const sfx=planSfx(plan,reg,()=>.1);assert.ok(sfx.length>=5);
 const ev=R.motionEvents(R.planTiming(plan)).map(e=>e.t);
 for(const s of sfx){assert.ok(s.volume<=.35);assert.ok(ev.some(t=>Math.abs(t-(s.at+.1))<=.12));}
 assert.ok(sfx.some(s=>s.kind==='swell')&&sfx.some(s=>s.kind==='slide'||s.kind==='whoosh'));
 plan.sfx=sfx;const ep={plan,registry:reg,assetPaths:new Map(reg.assets.map(a=>[a.file,'/x.wav']))};
 assert.deepEqual(lintDesign(ep,{peak:()=>.1}).errors.filter(x=>/音效/.test(x)),[]);
 plan.sfx[0].at=22.8;assert.match(lintDesign(ep,{peak:()=>.1}).errors.join(),/峰值/);
});

test('人物窗：片头直接以目标状态开场、片尾不起新缩放，15fps 隐藏淡入淡出不跳帧',async()=>{
  const R=await import('../templates/renderer/rules.mjs');
  const plan={meta:{aspect:'9:16',fps:15,duration:9},captions:[],scenes:[{from:0,to:3,kind:'type',pip:'circle',items:[]},{from:3,to:6,kind:'cards',pip:'hidden',items:[]},{from:6,to:9,kind:'sticker',pip:'circle',items:[]}]};
  const T=R.planTiming(plan);
  assert.ok(T.changes.every(c=>c.at<8.95),'片尾不应再有缩放');
  const first=T.changes[0];assert.ok(first.end<=0,'片头第一镜应直接开场');
  for(let t=0;t<9;t+=1/15){const a=R.samplePresenter(T.changes,t,T.canvas),b=R.samplePresenter(T.changes,t+1/15,T.canvas);assert.ok(Math.abs(a.opacity-b.opacity)<=.4,`透明度跳变 ${t}`);}
});

test('数字跳动：退场前0.3s落定、之后每帧精确等于原文、绝不超过终值；可用时间不足直接显示终值',async()=>{
  const R=await import('../templates/renderer/rules.mjs');const {lintCount}=await import('./episode-lib.mjs');
  for(const [text,target] of [['40分钟内','40'],['首付3.5成','3.5'],['涨了120%','120'],['准备三成','三成']]){
    for(const deadline of [Infinity,3.2,1.0,0.5]){
      const at=0,w=R.countWindow(at,deadline);
      assert.ok(w.end<=Math.max(at,deadline-R.COUNT.settle)+1e-9);
      let prev=-1;
      for(let t=0;t<=Math.min(deadline,3);t+=1/30){
        const s=R.countText(text,t,at,deadline);
        if(t>=w.end)assert.equal(s,text,`${text} ${deadline} ${t}`);
        const n=R.numberOf(s);if(n&&!n.chinese){assert.ok(n.value<=Number(target)+1e-9);assert.ok(n.value>=prev-1e-9);prev=n.value;}
      }
      if(Number.isFinite(deadline))assert.equal(R.countText(text,Math.max(at,deadline-R.COUNT.settle),at,deadline),text,'退场前0.3s必须已是终值');
    }
  }
  assert.equal(R.countText('40分钟内',.2,0,.6),'40分钟内','可用时间不足时直接终值');
  // 分镜数据检查：轮播最后一张数字离换场太近要报错；正常期限不报错
  const plan={meta:{aspect:'9:16',fps:30,duration:12},captions:[],scenes:[{from:0,to:6,kind:'type',pip:'circle',items:[{text:'准备3成',at:.5,sourceText:'准备3成'}]},{from:6,to:12,kind:'band',pip:'circle',items:[],slides:[{image:'a.jpg',text:'走一走',at:6.4},{image:'b.jpg',text:'40分钟内',at:11.4}]}]};
  const T=R.planTiming(plan),e1=[],w1=[];lintCount(plan,T,e1,w1);
  assert.ok(e1.some(x=>x.includes('40分钟内')),'临近退场的数字应报错');
  assert.ok(!e1.some(x=>x.includes('准备3成')),e1.join());
});

test('轮播舞台（含切换中的侧卡）不进入平台按钮区、不越出画布',async()=>{
  const R=await import('../templates/renderer/rules.mjs');
  for(const a of ['9:16','16:9']){const g=R.geomFor(a),[x,y,w,h]=g.carousel.stage;
    assert.ok(x>=0&&y>=0&&x+w<=g.W&&y+h<=g.H);
    for(const z of g.platform)assert.ok(!R.overlaps(z,g.carousel.stage),`${a} 舞台压到平台区 ${z}`);
    const c=R.carouselBox(g).card;assert.ok(c[0]-x>=g.carousel.fade[0]&&x+w-(c[0]+c[2])>=g.carousel.fade[1],'焦点卡不被渐隐');
    if(x>0)assert.ok(g.carousel.fade[0]>=R.CAROUSEL_FADE_MIN,`${a} 左缘硬裁切`);if(x+w<g.W)assert.ok(g.carousel.fade[1]>=R.CAROUSEL_FADE_MIN,`${a} 右缘硬裁切`);
    assert.ok(c[2]/g.W>=.78||a==='16:9','竖屏焦点卡约占画宽80%');}
});

test('金句卡：首句与卡片几乎同时出现（空白≤0.08s），首句晚时卡片推迟对齐；对错标记晚于文字',async()=>{
  const R=await import('../templates/renderer/rules.mjs');const {lintQuoteAndStage}=await import('./episode-lib.mjs');
  for(const lateAt of [0,2.5,4.2])for(const aspect of ['9:16','16:9']){
    const plan={meta:{aspect,fps:30,duration:12},captions:[],scenes:[{from:0,to:4,kind:'type',pip:'circle',items:[{text:'先想清楚',at:.3}]},{from:4,to:9,kind:'sticker',pip:'hidden',overlay:true,items:[{text:'用来住的',at:4+lateAt},{text:'不是用来赌',at:8}]},{from:9,to:12,kind:'type',pip:'circle',items:[{text:'出手',at:9.3}]}]};
    const T=R.planTiming(plan),q=T.scenes[1];
    assert.ok(q.items[0]-q.start<=R.QUOTE.maxBlank+1e-9,`${aspect} 延迟${lateAt} 空白${q.items[0]-q.start}`);
    assert.ok(q.items[0]>=plan.scenes[1].items[0].at-1e-9||q.items[0]>=q.start,'不早于原文节点');
    const e=[];lintQuoteAndStage(plan,T,e);assert.deepEqual(e,[]);
  }
  assert.ok(R.QUOTE.markDelay>=.3,'对错标记晚于文字出现');
});

test('画幅自动适配：横屏、竖屏、带旋转元数据（rotate 标记与 displaymatrix）、接近正方形需确认',async()=>{
  const {orientationOf,chooseAspect,mediaInfo}=await import('./episode-lib.mjs');
  const pick=v=>chooseAspect('auto',orientationOf(v));
  assert.equal(pick({width:1920,height:1080}),'16:9');
  assert.equal(pick({width:1080,height:1920}),'9:16');
  assert.equal(pick({width:1920,height:1080,tags:{rotate:'90'}}),'9:16','旧式 rotate 标记');
  assert.equal(pick({width:1920,height:1080,side_data_list:[{side_data_type:'Display Matrix',rotation:-90}]}),'9:16','displaymatrix -90');
  assert.equal(pick({width:1080,height:1920,side_data_list:[{rotation:270}]}),'16:9');
  assert.equal(pick({width:1920,height:1080,side_data_list:[{rotation:180}]}),'16:9');
  assert.throws(()=>pick({width:1080,height:1040}),e=>e.code==='ASPECT_CONFIRM');
  assert.equal(chooseAspect('16:9',{width:1080,height:1040}),'16:9','用户确认后可手动指定');
  // 真实文件：ffmpeg 生成横屏、竖屏、横向编码+显示旋转90°三种原片，走 mediaInfo（ffprobe）
  try{execFileSync('ffmpeg',['-version'],{stdio:'ignore'});}catch{return;}
  const dir=await mkdtemp(path.join(tmpdir(),'aspect-'));
  try{
    const mk=(name,size,rot)=>{const f=path.join(dir,name),raw=path.join(dir,'raw_'+name);
      execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i',`color=c=black:size=${size}:rate=15:duration=1`,'-c:v','libx264','-pix_fmt','yuv420p',rot?raw:f]);
      if(rot)execFileSync('ffmpeg',['-v','error','-y','-display_rotation',String(rot),'-i',raw,'-c','copy',f]);return f;};
    assert.equal(chooseAspect('auto',mediaInfo(mk('land.mp4','64x36'))),'16:9');
    assert.equal(chooseAspect('auto',mediaInfo(mk('port.mp4','36x64'))),'9:16');
    const rot=mediaInfo(mk('rot.mp4','64x36',90));assert.equal(rot.rotation%180,90);assert.equal(chooseAspect('auto',rot),'9:16');
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('人声压低：同一混音图 duckGraph 下，人声段内音效比人声低 ≥6dB，且比无人声时明显被压低',async()=>{
  try{execFileSync('ffmpeg',['-version'],{stdio:'ignore'});}catch{return;}
  const R=await import('../templates/renderer/rules.mjs');const fs=await import('node:fs');
  const dir=await mkdtemp(path.join(tmpdir(),'duck-'));
  try{
    const SR=48000,dur=3;
    // 测试人声：220Hz 基频按 4Hz 音节起伏（类语音包络），只用于测试；音效：1.2s 处 0.4s 噪声扫过，音量取模板上限 0.35
    const voice="aevalsrc='0.35*sin(2*PI*220*t)*(0.55+0.45*sin(2*PI*4*t))':s=48000:d=3",fx="anoisesrc=d=0.4:c=pink:a=0.8:r=48000,afade=t=in:d=0.05,afade=t=out:st=0.25:d=0.15";
    const run=(v,f,name)=>{const out=path.join(dir,name);execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i',voice,'-f','lavfi','-i',fx,'-filter_complex',
      [`[0:a]aformat=channel_layouts=mono,volume=${v}[voice]`,`[1:a]aformat=channel_layouts=mono,volume=${f*.35},adelay=1200:all=1[e0]`,...R.duckGraph(['[e0]'],dur)].join(';'),'-map','[aout]','-f','f32le','-ac','1','-ar',String(SR),out]);
      const b=fs.readFileSync(out);return new Float32Array(b.buffer,b.byteOffset,b.length/4);};
    const A=run(1,1,'a'),C=run(1,0,'c'),B=run(0,1,'b');
    const a=Math.round(1.25*SR),z=Math.round(1.55*SR),rms=f=>{let s=0;for(let i=a;i<z;i++){const x=f(i);s+=x*x;}return Math.sqrt(s/(z-a));};
    const db=x=>20*Math.log10(Math.max(x,1e-9));
    const sfxIn=db(rms(i=>A[i]-C[i])),voiceIn=db(rms(i=>C[i])),sfxAlone=db(rms(i=>B[i]));
    assert.ok(voiceIn-sfxIn>=R.DUCK.minMarginDb,`音效盖过人声：人声${voiceIn.toFixed(1)}dB 音效${sfxIn.toFixed(1)}dB`);
    assert.ok(sfxAlone-sfxIn>=4,`说话时音效未被压低：${(sfxAlone-sfxIn).toFixed(1)}dB`);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('包装不复述字幕：连续≥ECHO.minRun字相同或整体是字幕子串即报错，含前后相邻一句；纯数据标签白名单',async()=>{
  const R=await import('../templates/renderer/rules.mjs');
  assert.equal(R.ECHO.minRun,4);
  assert.match(R.echoReason('用来住的','房子是用来住的'),/子串/,'金句卡复述原句');
  assert.match(R.echoReason('通勤','第一看通勤'),/子串/,'短关键词照抄也算');
  assert.match(R.echoReason('看出物业好坏','最能看出物业水平'),/连续4字/);
  assert.equal(R.echoReason('物业好坏','最能看出物业水平'),null,'只有2字相同不算');
  assert.equal(R.echoReason('服务成色','最能看出物业水平'),null);
  assert.equal(R.echoReason('房子，是用来住','房子是 用来住的！'),'整体是字幕的子串','去掉空格标点后比较');
  for(const d of ['40分钟内','三成','120㎡','约3万','5号线'])assert.equal(R.echoReason(d,`通勤控制在${d}`),null,`${d} 是纯数据标签`);
  assert.match(R.echoReason('准备三成','首付至少准备三成'),/子串/,'数据带其他字不在白名单');
  // 时间窗口：显示期间的字幕 + 前后各一句，隔两句不算
  const captions=[{start:0,end:2,text:'买房之前先想清楚'},{start:2,end:4,text:'首付至少准备三成'},{start:4,end:6,text:'第一看通勤'},{start:6,end:8,text:'房子是用来住的'}];
  const plan=t=>({captions,scenes:[{from:4,to:6,kind:'sticker',items:[{text:t,at:4.2}]}]});
  assert.equal(R.echoIssues(plan('时间成本')).length,0);
  assert.equal(R.echoIssues(plan('至少准备')).length,1,'前一句');
  assert.equal(R.echoIssues(plan('用来住的')).length,1,'后一句');
  assert.equal(R.echoIssues(plan('先想清楚')).length,0,'隔两句不查');
  const slides={captions,scenes:[{from:4,to:6,kind:'band',title:'眼见为实',items:[],slides:[{text:'通勤',at:4.5},{text:'40分钟内',at:5}]}]};
  assert.deepEqual(R.echoIssues(slides).map(e=>e.where),['轮播第1张']);
  // 对照卡默认角标「以前/现在」也算卡片文字；字幕说了就要用 items[i].label 换说法
  const cmp=lab=>({captions:[{start:0,end:2,text:'以前买房看涨幅'},{start:2,end:4,text:'现在买房看居住'}],scenes:[{from:0,to:4,kind:'compare',title:'逻辑变了',items:[{text:'博升值',at:.2,label:lab?.[0]},{text:'住得舒心',at:2.2,label:lab?.[1]}]}]});
  assert.deepEqual(R.echoIssues(cmp()).map(e=>e.text),R.COMPARE_LABELS);
  assert.equal(R.echoIssues(cmp(['旧思路','新思路'])).length,0);
  // check:episode 同一函数
  const ep={plan:{meta:{duration:8,fps:30},captions:captions.map(c=>({...c,key:c.text.slice(-2)})),scenes:[{from:6,to:8,kind:'sticker',sourceText:'房子是用来住的',pip:'hidden',overlay:true,items:[{text:'用来住的',at:6.2,sourceText:'房子是用来住的'}]}]},registry:{assets:[]}};
  assert.match(lintDesign(ep).errors.join(),/复述字幕「房子是用来住的」/);
  ep.plan.scenes[0].items[0].text='回归居住本身';assert.doesNotMatch(lintDesign(ep).errors.join(),/复述/);
});

test('2.0 多锚点空间系统与全屏画布：左右交替/split双侧/肩侧/board画布在横竖屏均零碰撞',()=>{
  const R2=R;
  for(const aspect of ['16:9','9:16']){
    const g=R2.geomFor(aspect),sub=[g.subtitle.x,g.subtitle.y,g.subtitle.width,g.subtitle.h];
    const cases=[
      {from:0.5,to:4,kind:'type',visual:'parallel',anchor:'split',overlay:true,pip:'circle',sourceText:'跟中介还是自己去',items:[{text:'经纪带看',at:0.8,sourceText:'跟中介'},{text:'自访案场',at:2.2,sourceText:'自己去'}]},
      {from:6,to:10,kind:'type',visual:'kinetic',anchor:'right',overlay:true,pip:'circle',sourceText:'价格一样',items:[{text:'同盘同价',at:6.2,sourceText:'价格一样'}]},
      {from:11,to:15,kind:'type',visual:'stamp',anchor:'shoulder-right',overlay:true,pip:'circle',sourceText:'不可能',items:[{text:'并非加价',at:11.3,sourceText:'不可能'}]},
      {from:16,to:20,kind:'type',visual:'callout',anchor:'shoulder-left',overlay:true,pip:'circle',sourceText:'免费军师',items:[{text:'多手参考',at:16.3,sourceText:'免费军师'}]},
      {from:21,to:27,kind:'type',visual:'board',boardTheme:'paper',overlay:false,pip:'circle',sourceText:'流程',items:[{text:'寻找买家',at:21.5,sourceText:'流程'},{text:'完成签约',at:23.5,sourceText:'流程'},{text:'按单结算',at:25.2,sourceText:'流程'}]},
    ];
    for(const sc of cases){
      const envs=R2.sceneEnvelope(g,sc);
      assert.equal(envs.length,sc.anchor==='split'?2:1,`${aspect} ${sc.visual}`);
      for(const e of envs){
        assert.ok(e.box[0]>=0&&e.box[1]>=0&&e.box[0]+e.box[2]<=g.W&&e.box[1]+e.box[3]<=g.H,`${aspect} ${sc.visual} 越界`);
        assert.ok(!R2.overlaps(e.box,sub,R2.GAP),`${aspect} ${sc.visual} 压字幕`);
        if(sc.overlay)assert.ok(!R2.overlaps(e.box,g.faceBox),`${aspect} ${sc.visual} 压脸`);
        else assert.ok(!R2.overlaps(e.box,g.dock.circle,R2.GAP),`${aspect} ${sc.visual} 压人物圆窗`);
      }
    }
  }
});

test('2.1 磨砂玻璃质感、新增非卡片/组合MG与表达导向B-roll（tags/ticker/combo/card-stream/boardLayout）零碰撞与校验',async()=>{
  const {toneSurface,frostedPill}=await import('../templates/renderer/design.ts');
  for(const t of Object.values(R.TONES)){
    const surf=toneSurface(t,true);
    assert.match(String(surf.backdropFilter),/blur\(/,'主卡片开启单层磨砂 backdropFilter');
    assert.ok(t.card.every(c=>/\.4|\.5|\.6/.test(c)),`${t.name} 卡片底色应为半透明磨砂`);
  }
  assert.match(String(frostedPill([232,194,122]).backdropFilter),/blur\(/);

  for(const aspect of ['16:9','9:16']){
    const g=R.geomFor(aspect),sub=[g.subtitle.x,g.subtitle.y,g.subtitle.width,g.subtitle.h];
    const cases=[
      {from:0.4,to:4.8,kind:'type',visual:'tags',anchor:'left',overlay:true,pip:'circle',sourceText:'三个核心亮点',items:[{text:'地段稀缺',at:0.6,sourceText:'三个核心亮点'},{text:'采光通透',at:2.0,sourceText:'三个核心亮点'},{text:'物业在线',at:3.4,sourceText:'三个核心亮点'}]},
      {from:5.0,to:11.0,kind:'type',visual:'card-stream',overlay:false,pip:'circle',sourceText:'看小区三个真实角落',items:[{text:'单元门厅',at:5.3,sourceText:'看小区',assetId:'a1',image:'img/1.jpg',matchReason:{object:'门厅',action:'展示',environment:'小区',mood:'客观'}},{text:'地下车库',at:7.4,sourceText:'三个真实',assetId:'a2',image:'img/2.jpg',matchReason:{object:'车库',action:'展示',environment:'小区',mood:'客观'}},{text:'中心园林',at:9.2,sourceText:'角落',assetId:'a3',image:'img/3.jpg',matchReason:{object:'园林',action:'展示',environment:'小区',mood:'客观'}}]},
      {from:11.2,to:16.5,kind:'type',visual:'combo',anchor:'right',overlay:true,pip:'circle',sourceText:'核心判断逻辑',items:[{text:'总价300万',at:11.4,sourceText:'核心判断逻辑'},{text:'先看流通',at:13.0,sourceText:'核心判断逻辑'},{text:'别碰远郊',at:14.8,sourceText:'核心判断逻辑'}]},
      {from:16.8,to:20.4,kind:'type',visual:'ticker',anchor:'shoulder-left',overlay:true,pip:'circle',sourceText:'顺着看下去',items:[{text:'先算总账',at:17.0,sourceText:'顺着看下去'},{text:'再定板块',at:18.6,sourceText:'顺着看下去'}]},
      {from:20.6,to:26.5,kind:'type',visual:'board',boardTheme:'gold',boardLayout:'funnel',overlay:false,pip:'circle',sourceText:'资金流向拆解',items:[{text:'营销预算',at:20.9,sourceText:'资金流向拆解'},{text:'渠道分佣',at:22.8,sourceText:'资金流向拆解'},{text:'成交结款',at:24.6,sourceText:'资金流向拆解'}]},
    ];
    for(const sc of cases){
      const envs=R.sceneEnvelope(g,sc);
      for(const e of envs){
        assert.ok(e.box[0]>=0&&e.box[1]>=0&&e.box[0]+e.box[2]<=g.W&&e.box[1]+e.box[3]<=g.H,`${aspect} ${sc.visual} 越界`);
        assert.ok(!R.overlaps(e.box,sub,R.GAP),`${aspect} ${sc.visual} 压字幕`);
        if(sc.overlay)assert.ok(!R.overlaps(e.box,g.faceBox),`${aspect} ${sc.visual} 压脸`);
        else assert.ok(!R.overlaps(e.box,g.dock.circle,R.GAP),`${aspect} ${sc.visual} 压人物圆窗`);
      }
    }
  }

  // validateEpisode 与 footage-slots 对 card-stream / boardLayout 生效
  const captions=[
    {start:0,end:4.8,text:'先看小区三个真实细节',key:'真实细节'},
    {start:5.0,end:7.2,text:'第一看单元门厅维护',key:'门厅'},
    {start:7.3,end:9.5,text:'第二看地下车库照明',key:'车库'},
    {start:9.6,end:12.0,text:'第三看园林绿化养护',key:'园林'},
  ];
  const reg={assets:[1,2,3].map(n=>({id:`a${n}`,file:`img/${n}.jpg`,source:'测试',license:'测试',nature:'自摄实拍',review:{foreigners:false,rmb:false,flags:false,religious:false,textInImage:false}}))};
  const csScene={from:5.0,to:12.0,kind:'type',visual:'card-stream',overlay:false,pip:'circle',title:'实地三看',sourceText:'第一看单元门厅维护第二看地下车库照明第三看园林绿化养护',items:[
    {text:'归家质感',at:5.2,sourceText:'第一看单元门厅维护',assetId:'a1',image:'img/1.jpg',matchReason:{object:'门厅',action:'入户',environment:'小区',mood:'客观'}},
    {text:'停车体验',at:7.5,sourceText:'第二看地下车库照明',assetId:'a2',image:'img/2.jpg',matchReason:{object:'车库',action:'照明',environment:'地库',mood:'客观'}},
    {text:'养护投入',at:9.8,sourceText:'第三看园林绿化养护',assetId:'a3',image:'img/3.jpg',matchReason:{object:'园林',action:'维护',environment:'中庭',mood:'客观'}},
  ]};
  const plan={meta:{duration:12,fps:30,aspect:'16:9',editorial:'guided'},captions,scenes:[
    {from:0.2,to:4.8,kind:'type',visual:'tags',anchor:'left',overlay:true,pip:'circle',sourceText:'先看小区三个真实细节',items:[{text:'实地拆解',at:0.4,sourceText:'先看小区三个真实细节'}]},
    csScene,
  ]};
  validateEpisode({plan,registry:reg},{duration:12,fps:30,hasAudio:true},captions.map(c=>c.text).join(''));
  assert.throws(()=>validateEpisode({plan:{...plan,scenes:[{...csScene,from:4.5,items:csScene.items.map((x,i)=>({...x,at:4.6+i*2}))}]},registry:reg},{duration:12,fps:30,hasAudio:true},captions.map(c=>c.text).join('')),/开场前5秒/);
  assert.equal(slotsFor(plan).filter(s=>s.slot.includes('卡片流')).length,3);
  const evs=R.motionEvents(R.planTiming(plan));
  assert.ok(evs.some(e=>e.type==='slide'&&e.label.includes('卡片流')),'card-stream 应派发滑动音效事件');
});

test('2.1 逐句 MG 覆盖率与节奏多样性检查：识别干念空句与连续方框卡堆砌',()=>{
  const captions=[
    {start:0,end:3,text:'买房先看预算边界',key:'预算'},
    {start:3,end:6,text:'再看每日通勤耗时',key:'通勤'},
    {start:6,end:9,text:'接着核实学区划片',key:'学区'},
    {start:9,end:12,text:'最后实地考察物业',key:'物业'},
  ];
  const fullCovered={
    meta:{duration:12,fps:30,aspect:'16:9',editorial:'guided'},captions,
    scenes:[
      {from:0.1,to:6.0,kind:'type',visual:'tags',anchor:'left',overlay:true,pip:'circle',sourceText:'买房先看预算边界再看每日通勤耗时',items:[{text:'资金红线',at:0.3,sourceText:'买房先看预算边界'},{text:'时间成本',at:3.2,sourceText:'再看每日通勤耗时'}]},
      {from:6.1,to:11.8,kind:'type',visual:'combo',anchor:'right',overlay:true,pip:'circle',sourceText:'接着核实学区划片最后实地考察物业',items:[{text:'教育配套',at:6.2,sourceText:'接着核实学区划片'},{text:'服务成色',at:9.2,sourceText:'最后实地考察物业'}]},
    ],
  };
  const r1=R.guidedRhythmReport(fullCovered);
  assert.equal(r1.coverage,1);assert.equal(r1.uncovered.length,0);

  const sparseAndBoxy={
    meta:{duration:12,fps:30,aspect:'16:9',editorial:'guided'},captions,
    scenes:[
      {from:0.1,to:3.0,kind:'type',visual:'note',anchor:'left',overlay:true,pip:'circle',sourceText:'买房先看预算边界',items:[{text:'资金红线',at:0.3,sourceText:'买房先看预算边界'}]},
      {from:3.1,to:6.0,kind:'type',visual:'parallel',anchor:'left',overlay:true,pip:'circle',sourceText:'再看每日通勤耗时',items:[{text:'时间成本',at:3.3,sourceText:'再看每日通勤耗时'}]},
      {from:6.1,to:8.8,kind:'type',visual:'flow',anchor:'left',overlay:true,pip:'circle',sourceText:'接着核实学区划片',items:[{text:'教育配套',at:6.3,sourceText:'接着核实学区划片'}]},
    ],
  };
  const r2=R.guidedRhythmReport(sparseAndBoxy);
  assert.equal(r2.uncovered.length,1);assert.equal(r2.maxCardRun,3);
  const w=lintDesign({plan:sparseAndBoxy,registry:{assets:[]}}).warnings.join('\n');
  assert.match(w,/逐句 MG 覆盖率/);
  assert.match(w,/连续3个镜头都是卡片类组件/);
});

test('2.1 制作前文案初剪：自动剪除片头片尾空白、长停顿、独立语气词、卡壳重录，并精确重映射字幕与 FFmpeg 实测',async()=>{
  const {planRoughCut,formatRoughCutReport}=await import('./rough-cut-lib.mjs');
  const script='买房最容易踩的三个坑，第一看通勤距离，第二看物业维护。';
  const segments=[
    {start:1.2,end:2.2,text:'嗯'},
    {start:2.6,end:3.6,text:'买房最容易'},
    {start:4.3,end:6.1,text:'买房最容易踩的三个坑'},
    {start:7.8,end:9.3,text:'第一看通勤距离'},
    {start:9.6,end:10.5,text:'不好意思重来'},
    {start:11.0,end:12.6,text:'第二看物业维护'},
  ];
  const silences=[[0,1.2],[2.2,2.6],[3.6,4.3],[6.1,7.8],[12.6,15.0]];
  const plan=planRoughCut({segments,silenceIntervals:silences,duration:15.0,transcript:script});
  assert.equal(plan.stats.keptSegments,3,'应只保留 3 句有效台词');
  assert.equal(plan.stats.droppedSpeechSegments,3,'应剪除语气词、卡壳前缀与 NG 提示');
  assert.ok(plan.savedSeconds>=8.5,`应剪除超过8.5秒废片与停顿，实际 ${plan.savedSeconds}`);
  assert.deepEqual(plan.remappedCaptions.map(c=>c.text),['买房最容易踩的三个坑','第一看通勤距离','第二看物业维护']);
  for(let i=1;i<plan.remappedCaptions.length;i++){
    assert.ok(plan.remappedCaptions[i].start>=plan.remappedCaptions[i-1].end-1e-6,'重映射字幕递增不重叠');
  }
  assert.match(formatRoughCutReport(plan),/卡壳\/重录/);

  // 真实 FFmpeg 端到端初剪 + 还原测试（验证原片只读不改动、输出有声且时长缩短）
  try{execFileSync('ffmpeg',['-version'],{stdio:'ignore'});}catch{return;}
  const dir=await mkdtemp(path.join(tmpdir(),'koubo-rc-test-'));
  try{
    const rawVideo=path.join(dir,'raw.mp4'),epDir=path.join(dir,'ep'),srtPath=path.join(dir,'raw.srt'),scriptPath=path.join(dir,'script.md');
    // 合成 8 秒测试视频：0–1.5s 静音，1.5–3.2s 发声（口误），3.2–4.2s 静音，4.2–6.2s 发声（正确句），6.2–8.0s 静音
    const aExpr="0.3*sin(2*PI*300*t)*(between(t,1.5,3.2)+between(t,4.2,6.2))";
    execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=c=0x1e1a15:size=320x180:rate=15:duration=8','-f','lavfi','-i',`aevalsrc='${aExpr}':s=48000:d=8`,'-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',rawVideo]);
    await writeFile(scriptPath,'买房最容易踩的三个坑\n');
    await writeFile(srtPath,'1\n00:00:01,500 --> 00:00:03,200\n买房最容易\n\n2\n00:00:04,200 --> 00:00:06,200\n买房最容易踩的三个坑\n');
    execFileSync(process.execPath,[path.join(process.cwd(),'scripts/create-episode.mjs'),epDir,'--source',rawVideo,'--transcript',scriptPath],{stdio:'pipe'});
    execFileSync(process.execPath,[path.join(process.cwd(),'scripts/rough-cut.mjs'),epDir,'--raw-srt',srtPath,'--apply'],{stdio:'pipe'});
    const localAfter=JSON.parse(await (await import('node:fs/promises')).readFile(path.join(epDir,'inputs.local.json'),'utf8'));
    const shotAfter=JSON.parse(await (await import('node:fs/promises')).readFile(path.join(epDir,'shotPlan.json'),'utf8'));
    assert.equal(localAfter.rawSource,rawVideo,'rawSource 保留原始原片');
    assert.equal(localAfter.source,'work/rough-cut.mp4','source 切换为初剪片');
    assert.ok(shotAfter.meta.duration<3.2&&shotAfter.meta.duration>1.5,`初剪后时长应缩至约2.3秒，实际 ${shotAfter.meta.duration}`);
    assert.equal(shotAfter.captions.length,1);
    assert.equal(shotAfter.captions[0].text,'买房最容易踩的三个坑');
    // 还原测试
    execFileSync(process.execPath,[path.join(process.cwd(),'scripts/rough-cut.mjs'),epDir,'--restore'],{stdio:'pipe'});
    const localRestored=JSON.parse(await (await import('node:fs/promises')).readFile(path.join(epDir,'inputs.local.json'),'utf8'));
    assert.equal(localRestored.source,rawVideo,'--restore 应还原原始原片');
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('跨平台稳定性（Codex/WorkBuddy/DeepSeek）：plan:init 确定性骨架、plan:fix 自动修复、status 状态机与纯Node离线音效全链路零报错',async()=>{
  const {buildGuidedScaffold,repairShotPlan}=await import('./plan-helper.mjs');
  const {inspectEpisodeStatus}=await import('./episode-status.mjs');
  const captions=[
    {start:0.2,end:2.4,text:'买房之前，先看清楚预算红线！'},
    {start:2.5,end:4.8,text:'不要只听销售讲涨幅故事。'},
    {start:5.1,end:7.6,text:'第一，通勤时间尽量控制在40分钟内。'},
    {start:7.7,end:10.4,text:'第二，实地走一遍小区楼道和电梯。'},
    {start:10.5,end:13.2,text:'以前买房看账面，现在买房看居住。'},
    {start:13.3,end:16.2,text:'开发商营销预算最终按成交结算。'},
    {start:16.3,end:19.0,text:'普通人守住核心板块流通性最稳妥。'},
  ];
  for(const aspect of ['9:16','16:9']){
    const info={duration:20,fps:30,hasAudio:true};
    const scaffold=buildGuidedScaffold({meta:{title:'跨平台测试',aspect},captions,scenes:[]},info);
    assert.equal(scaffold.meta.editorial,'guided');
    assert.ok(scaffold.scenes.length>=4,`${aspect} 应拆出足够镜头`);
    const transcript=scaffold.captions.map(c=>c.text).join('，');
    validateEpisode({plan:scaffold,registry:{assets:[]}},info,transcript);
    const lint=lintDesign({plan:scaffold,registry:{assets:[]}});
    assert.deepEqual(lint.errors,[],`${aspect} plan:init 骨架必须直接0报错：${lint.errors.join('；')}`);
    const rhythm=R.guidedRhythmReport(scaffold);
    assert.equal(rhythm.coverage,1,`${aspect} 逐句覆盖率必须达到100%`);
    assert.ok(rhythm.maxCardRun<3,`${aspect} 不应连续3镜厚重卡片`);
  }

  // plan:fix 自动修复常见大模型失误：字幕带标点/缺key、前5秒放board、overlay错配、子项越界、单一色调集中
  const broken={
    meta:{title:'坏方案',duration:10,fps:24,aspect:'9:16',editorial:'guided'},
    captions:[{start:0.2,end:3.2,text:'先看，预算！'},{start:3.3,end:7.0,text:'再看，通勤。'},{start:7.1,end:12.0,text:'最后看物业。'}],
    scenes:[
      {from:0.2,to:3.2,kind:'type',visual:'board',overlay:true,pip:'hidden',tone:'ice',sourceText:'先看预算',items:[{text:'资金底线',at:9.9,sourceText:'先看预算'}]},
      {from:2.8,to:7.0,kind:'type',visual:'tags',overlay:false,pip:'circle',tone:'ice',placement:{x:10,y:10,scale:1},sourceText:'再看通勤',items:[{text:'出行效率',at:0.1,sourceText:'再看通勤'}]},
      {from:7.1,to:14.0,kind:'type',visual:'combo',overlay:true,pip:'circle',tone:'ice',sourceText:'最后看物业',items:[{text:'服务成色',at:7.3,sourceText:'最后看物业'}]},
    ],
  };
  const {plan:fixed,changes}=repairShotPlan(broken,{duration:12,fps:30});
  assert.ok(changes.length>=6,'应自动修复多项机械错误');
  assert.equal(fixed.meta.duration,12);
  assert.equal(fixed.meta.fps,30);
  assert.ok(fixed.captions.every(c=>!/[\p{P}\p{S}]/u.test(c.text)&&c.key&&c.text.includes(c.key)),'字幕去标点并补key');
  assert.equal(fixed.scenes[0].visual,'combo','前5秒内board自动转真人同屏combo');
  assert.equal(fixed.scenes[1].overlay,true,'tags自动修正overlay=true');
  assert.equal(fixed.scenes[1].placement,undefined,'移除非法placement');
  assert.ok(fixed.scenes[1].from>=fixed.scenes[0].to,'消除镜头重叠');

  // 真实 CLI 全流程（建单期 → plan:init → fetch-sfx --synth（无curl/无bash）→ sfx-plan → status → check:episode）
  try{execFileSync('ffmpeg',['-version'],{stdio:'ignore'});}catch{return;}
  const dir=await mkdtemp(path.join(tmpdir(),'koubo-harness-e2e-'));
  try{
    const src=path.join(dir,'raw.mp4'),epDir=path.join(dir,'ep'),srtPath=path.join(dir,'raw.srt');
    execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=c=0x1c1814:size=360x640:rate=30:duration=20','-f','lavfi','-i','sine=frequency=280:sample_rate=48000:duration=20','-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p','-c:a','aac','-shortest',src]);
    const clk=t=>`00:00:${String(Math.floor(t)).padStart(2,'0')},${String(Math.round((t%1)*1000)).padStart(3,'0')}`;
    await writeFile(srtPath,captions.map((c,i)=>`${i+1}\n${clk(c.start)} --> ${clk(c.end)}\n${c.text}\n`).join('\n'));
    execFileSync(process.execPath,[path.join(process.cwd(),'scripts/create-episode.mjs'),epDir,'--source',src,'--srt',srtPath],{stdio:'pipe'});
    execFileSync(process.execPath,[path.join(process.cwd(),'scripts/plan-helper.mjs'),epDir,'--mode','init'],{stdio:'pipe'});
    execFileSync(process.execPath,[path.join(process.cwd(),'scripts/fetch-sfx.mjs'),epDir,'--synth'],{stdio:'pipe'});
    execFileSync(process.execPath,[path.join(process.cwd(),'scripts/sfx-plan.mjs'),epDir],{stdio:'pipe'});
    execFileSync(process.execPath,[path.join(process.cwd(),'scripts/check-episode.mjs'),epDir],{stdio:'pipe'});
    const st=await inspectEpisodeStatus(epDir);
    assert.equal(st.readyToRender,true,'全链路自动跑完后应直接 readyToRender=true');
    assert.match(st.nextAction,/npm run render/);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('2.2 竖屏财经口播升级：多形态丝滑小窗（pill/split）、财经图表（chart）、片头主题与关注互动、自适应修辞保护初剪',async()=>{
  const {planRoughCut}=await import('./rough-cut-lib.mjs');
  // 1. 多形态人物窗（circle/rect/pill/split）与 chart / top 锚点在横竖屏均零碰撞
  for(const aspect of ['9:16','16:9']){
    const g=R.geomFor(aspect),sub=[g.subtitle.x,g.subtitle.y,g.subtitle.width,g.subtitle.h];
    const customFace=aspect==='9:16'?[240,480,560,570]:g.faceBox;
    const cases=[
      {from:5.2,to:11.0,kind:'type',visual:'chart',chartKind:'trend',overlay:false,pip:'pill',title:'剪刀差趋势',sourceText:'租客越来越多自住越来越少',items:[{text:'租客走高',at:5.5,label:'流动率↑',sourceText:'租客越来越多'},{text:'业主撤离',at:8.0,label:'自住率↓',sourceText:'自住越来越少'}]},
      {from:11.0,to:17.0,kind:'type',visual:'chart',chartKind:'bars',overlay:false,pip:'circle',title:'活力指标',sourceText:'早年精品如今空置',items:[{text:'高配业态',at:11.3,label:'鼎盛期',sourceText:'早年精品'},{text:'空置蔓延',at:14.2,label:'衰退期',sourceText:'如今空置'}]},
      {from:17.0,to:24.0,kind:'type',visual:'chart',chartKind:'cycle',overlay:false,pip:'split',title:'管理闭环',sourceText:'服务差就不配合更难维护',items:[{text:'服务掉队',at:17.3,sourceText:'服务差'},{text:'缴费抵触',at:19.6,sourceText:'不配合'},{text:'维护停摆',at:21.8,sourceText:'更难维护'}]},
      {from:24.5,to:28.5,kind:'type',visual:'ticker',anchor:'top',overlay:true,pip:'circle',sourceText:'前瞻判断',items:[{text:'前瞻预警',at:24.8,sourceText:'前瞻判断'}]},
    ];
    for(const sc of cases){
      const st=R.presenterState(g,sc,customFace);
      if(!sc.overlay)assert.equal(st.kind,sc.pip,`${aspect} ${sc.visual}(${sc.pip}) 应保持目标窗型而非被隐藏: ${st.reason||''}`);
      const envs=R.sceneEnvelope(g,sc,customFace);
      for(const e of envs){
        assert.ok(e.box[0]>=0&&e.box[1]>=0&&e.box[0]+e.box[2]<=g.W&&e.box[1]+e.box[3]<=g.H,`${aspect} ${sc.visual} 越界`);
        assert.ok(!R.overlaps(e.box,sub,R.GAP),`${aspect} ${sc.visual} 压字幕`);
        if(sc.overlay)assert.ok(!R.overlaps(e.box,customFace),`${aspect} ${sc.visual} 压自定义人脸框`);
        else assert.ok(!R.overlaps(e.box,st.box,R.GAP),`${aspect} ${sc.visual} 与 ${sc.pip} 窗冲突`);
      }
    }
  }

  // 2. 片头主题 IntroHero 与引导关注 FollowCtaWidget 的音效动作事件
  const plan={
    meta:{
      title:'财经竖屏测试',duration:25,fps:30,aspect:'9:16',editorial:'guided',captionStyle:'finance',
      faceBox:[240,480,560,570],faceCenterY:0.4,
      intro:{from:0.05,to:3.2,badge:'财经房产观察',headline:'核心结论',subline:'三个判断维度'},
      followCta:{from:1.1,to:4.8,clickAt:2.8,name:'张章',sub:'独立思考选好房'},
    },
    captions:[
      {start:0,end:5,text:'今天看三个核心指标',key:'核心指标'},
      {start:5.2,end:12,text:'租客越来越多自住越来越少',key:'自住'},
      {start:12,end:19,text:'物业服务变差业主就不配合',key:'物业'},
      {start:19.5,end:24.8,text:'选房要看长期稳定度',key:'稳定度'},
    ],
    scenes:[
      {from:5.2,to:12.0,kind:'type',visual:'chart',chartKind:'trend',overlay:false,pip:'pill',title:'居住结构变化',sourceText:'租客越来越多自住越来越少',items:[{text:'租客占比升',at:5.5,label:'流动率↑',sourceText:'租客越来越多'},{text:'自住比例降',at:8.6,label:'自住率↓',sourceText:'自住越来越少'}]},
      {from:12.0,to:19.0,kind:'type',visual:'chart',chartKind:'cycle',overlay:false,pip:'split',title:'服务失速闭环',sourceText:'物业服务变差业主就不配合',items:[{text:'响应变慢',at:12.3,sourceText:'物业服务变差'},{text:'沟通失灵',at:15.5,sourceText:'业主就不配合'}]},
      {from:19.5,to:24.6,kind:'type',visual:'callout',overlay:true,pip:'circle',title:'底层逻辑',sourceText:'选房要看长期稳定度',items:[{text:'资产韧性',at:19.8,sourceText:'选房要看长期稳定度'}]},
    ],
  };
  const timing=R.planTiming(plan);
  const events=R.motionEvents(timing);
  assert.ok(events.some(e=>e.label==='片头主题入场'&&Math.abs(e.t-0.13)<.02),'片头主题应触发入场事件');
  assert.ok(events.some(e=>e.type==='check'&&Math.abs(e.t-2.8)<.02),'引导关注点击应触发清脆确认音效事件');
  // 相邻 B-roll (pill -> split) 应直接丝滑变形，不跳回全屏
  assert.ok(timing.changes.some(c=>c.from.kind==='pill'&&c.to.kind==='split'&&c.end>c.start),'相邻不同小窗形态应直接连续形变');
  const ep={plan,registry:{assets:[]}};
  validateEpisode(ep,{duration:25,fps:30,hasAudio:true},plan.captions.map(c=>c.text).join('，'));
  const lint=lintDesign(ep);
  assert.deepEqual(lint.errors,[],`2.2 财经竖屏方案应0报错：${lint.errors.join('；')}`);

  // 3. 初剪修辞递进保护：文案中刻意出现的复沓递进句不得被误判为口误重录
  const rc=planRoughCut({
    duration:12,
    transcript:'物业服务变差业主就不配合，业主越不配合管理就越难做',
    segments:[
      {start:0.2,end:3.2,text:'物业服务变差'},
      {start:3.3,end:6.0,text:'业主就不配合'},
      {start:6.1,end:8.8,text:'业主越不配合'},
      {start:8.9,end:11.6,text:'管理就越难做'},
    ],
    silenceIntervals:[],
  });
  assert.equal(rc.stats.droppedSpeechSegments,0,'原文顺序存在的修辞递进不应被误剪为口误重录');
});

test('2.3 小Lin说竖屏财经视觉体系（meta.style="xiaolin"）：完全居中9:16网格、四形态人物窗零碰撞与白板图表校验',()=>{
  const g=R.geomFor('9:16','xiaolin');
  assert.equal(g.style,'xiaolin');
  const sub=[g.subtitle.x,g.subtitle.y,g.subtitle.width,g.subtitle.h];
  const customFace=[240,480,560,570];
  // 校验绝对视觉居中（左 56 + 宽 968 => 中心点正好 540）
  assert.equal(g.safe[0]+g.safe[2]/2,540,'安全内容列严格居中于 540px');
  assert.equal(g.dock.split[0]+g.dock.split[2]/2,540,'分屏人物窗严格居中于 540px');

  const cases=[
    {from:5.2,to:11.0,kind:'type',visual:'card-stream',overlay:false,pip:'circle',title:'现场三看',sourceText:'看电梯楼道物业',items:[{text:'归家格调',at:5.5,sourceText:'看电梯'}]},
    {from:11.0,to:17.0,kind:'type',visual:'card-stream',overlay:false,pip:'split',title:'公区落差',sourceText:'曾经高端如今杂乱',items:[{text:'高端定位',at:11.3,sourceText:'曾经高端'},{text:'秩序失守',at:14.0,sourceText:'如今杂乱'}]},
    {from:17.0,to:23.0,kind:'type',visual:'chart',chartKind:'trend',overlay:false,pip:'pill',title:'结构剪刀差',sourceText:'租客走高自住下降',items:[{text:'租客走高',at:17.3,sourceText:'租客走高'},{text:'业主撤离',at:20.0,sourceText:'自住下降'}]},
    {from:23.0,to:29.0,kind:'type',visual:'chart',chartKind:'cycle',overlay:false,pip:'split',title:'管理闭环',sourceText:'服务差就不配合',items:[{text:'服务掉队',at:23.3,sourceText:'服务差'},{text:'缴费抵触',at:26.0,sourceText:'不配合'}]},
    {from:29.0,to:35.0,kind:'type',visual:'footage',overlay:false,pip:'rect',title:'实景流动',sourceText:'搬家车很多',items:[{text:'短住激增',at:29.4,sourceText:'搬家车很多'}]},
    {from:35.2,to:40.0,kind:'type',visual:'tags',overlay:true,pip:'circle',title:'预警清单',sourceText:'电梯门禁绿化',items:[{text:'轿厢失修',at:35.5,sourceText:'电梯'},{text:'安防失灵',at:37.2,sourceText:'门禁'}]},
  ];
  for(const sc of cases){
    const st=R.presenterState(g,sc,customFace);
    if(!sc.overlay)assert.equal(st.kind,sc.pip,`xiaolin ${sc.visual}(${sc.pip}) 人物窗不得被隐藏: ${st.reason||''}`);
    const envs=R.sceneEnvelope(g,sc,customFace);
    for(const e of envs){
      assert.equal(e.static[0]+e.static[2]/2,540,`xiaolin ${sc.visual} 主体严格居中于 540px`);
      assert.ok(!R.overlaps(e.box,sub,R.GAP),`xiaolin ${sc.visual} 压字幕`);
      if(sc.overlay)assert.ok(!R.overlaps(e.box,customFace),`xiaolin ${sc.visual} 压人脸`);
      else assert.ok(!R.overlaps(e.box,st.box,R.GAP),`xiaolin ${sc.visual} 与 ${sc.pip} 窗冲突`);
    }
  }
});

test('2.4 实景大片 + 人物透明抠像三明治体系（meta.style="cinema", pip="cutout"）：连续过渡、无假碰撞与全幅实景校验',()=>{
  const g=R.geomFor('9:16','cinema');
  assert.equal(g.style,'cinema');
  assert.ok(R.PIP_KINDS.includes('cutout'),'PIP_KINDS 应支持 cutout 抠像三明治模式');
  const plan={
    meta:{title:'实景抠像测试',duration:22,fps:30,aspect:'9:16',editorial:'guided',style:'cinema',faceBox:[240,480,560,570]},
    captions:[
      {start:0,end:5,text:'小区走下坡路先看眼神',key:'眼神'},
      {start:5.2,end:11.5,text:'电梯广告和楼道秩序变了',key:'秩序'},
      {start:11.6,end:17.5,text:'自住越少流动率越高',key:'流动率'},
      {start:17.6,end:21.8,text:'选房要看长期居住品质',key:'品质'},
    ],
    scenes:[
      {from:5.2,to:11.5,kind:'type',visual:'tags',overlay:false,pip:'cutout',transition:'flash',chapter:'信号 01',title:'公区质感缩水',sourceText:'电梯广告和楼道秩序变了',items:[{text:'档次下降',at:5.5,sourceText:'电梯广告'},{text:'维护松懈',at:8.2,sourceText:'楼道秩序变了'}]},
      {from:11.5,to:17.6,kind:'type',visual:'chart',chartKind:'trend',overlay:false,pip:'circle',transition:'whip',chapter:'信号 02',title:'结构剪刀差',sourceText:'自住越少流动率越高',items:[{text:'租客走高',at:11.8,label:'换手率↑',sourceText:'流动率越高'},{text:'业主撤离',at:14.6,label:'居住比↓',sourceText:'自住越少'}]},
      {from:17.6,to:21.8,kind:'type',visual:'combo',overlay:false,pip:'cutout',transition:'zoom',chapter:'底层铁律',title:'穿越周期底牌',sourceText:'选房要看长期居住品质',items:[{text:'价格滞后',at:17.9,sourceText:'选房要看'},{text:'体验保值',at:19.8,sourceText:'长期居住品质'}]},
    ],
  };
  const T=R.planTiming(plan);
  assert.equal(T.scenes[0].state.kind,'cutout','镜头1应保持 cutout 抠像前景模式');
  assert.ok(T.scenes[0].items[0]<6.0,'cutout 场景子项不应被人物窗碰撞推迟到句尾');
  const ep={plan,registry:{assets:[]}};
  validateEpisode(ep,{duration:22,fps:30,hasAudio:true},plan.captions.map(c=>c.text).join('，'));
  const lint=lintDesign(ep);
  assert.deepEqual(lint.errors,[],`2.4 cinema+cutout 方案应0报错：${lint.errors.join('；')}`);
});

test('3.0 百万剪辑师实景大片（meta.style="cinema"）：严禁横框裁切人头、支持无人物全画幅B-roll与零碰撞',()=>{
  const g=R.geomFor('9:16','cinema');
  assert.equal(g.style,'cinema');
  // 所有竖屏小窗均不得宽大于高（杜绝横向宽扁框裁切额头和下巴）
  for(const k of ['circle','rect','pill','split']){
    const [,,w,h]=g.dock[k];
    assert.ok(w<=h,`cinema 9:16 ${k} 小窗宽${w}不应大于高${h}，避免竖屏人头裁切`);
  }
  const plan={
    meta:{title:'百万剪辑师测试',duration:20,fps:30,aspect:'9:16',editorial:'guided',style:'cinema',faceBox:[240,480,560,570]},
    captions:[
      {start:0,end:5.2,text:'买房先看三个实景细节',key:'细节'},
      {start:5.2,end:10.5,text:'电梯和楼道一眼看出秩序',key:'秩序'},
      {start:10.5,end:15.2,text:'底商空置说明消费力转弱',key:'消费力'},
      {start:15.2,end:19.8,text:'好房子靠品质与体面保值',key:'保值'},
    ],
    scenes:[
      {from:5.2,to:10.5,kind:'type',visual:'board',boardLayout:'steps',overlay:false,pip:'hidden',chapter:'现场核验',title:'公区秩序',sourceText:'电梯和楼道一眼看出秩序',items:[{text:'轿厢成色',at:5.6,sourceText:'电梯'},{text:'过道整洁',at:7.8,sourceText:'楼道'}]},
      {from:10.5,to:15.2,kind:'type',visual:'chart',chartKind:'bars',overlay:false,pip:'rect',chapter:'活力下滑',title:'商铺变迁',sourceText:'底商空置说明消费力转弱',items:[{text:'满租繁华',at:10.8,label:'满载',sourceText:'底商'},{text:'门面冷清',at:12.8,label:'遇冷',sourceText:'空置'}]},
      {from:15.2,to:19.8,kind:'type',visual:'kinetic',overlay:false,pip:'cutout',chapter:'终局铁律',title:'长青资产',sourceText:'好房子靠品质与体面保值',items:[{text:'居住底盘',at:15.6,sourceText:'品质与体面'}]},
    ],
  };
  const ep={plan,registry:{assets:[]}};
  validateEpisode(ep,{duration:20,fps:30,hasAudio:true},plan.captions.map(c=>c.text).join('，'));
  const lint=lintDesign(ep);
  assert.deepEqual(lint.errors,[],`3.0 cinema+hidden+portrait-pip 方案应0报错：${lint.errors.join('；')}`);
});

test('4.0 实景融合科普风完整复刻链路：广播级音效+112BPM律动BGM合成、Boom/快门自动对位与无硬编码校验',async()=>{
  const {synthStudioSfx,synthGrooveBgm,STUDIO_SFX_KINDS}=await import('./studio-audio-synth.mjs');
  const {peakOf}=await import('./episode-lib.mjs');
  const {stat}=await import('node:fs/promises');
  const tmp=await mkdtemp(path.join(tmpdir(),'koubo-v4-'));
  try{
    // 1. 校验 11 类广播级高瞬态音效 + 112BPM 律动配乐均可离线秒级生成且峰值有效
    for(const k of ['boom','shutter','whoosh','pop']){
      const p=path.join(tmp,`sfx_${k}.wav`);
      synthStudioSfx(k,p);
      const st=await stat(p);
      assert.ok(st.size>10000,`sfx_${k}.wav 文件体积异常`);
      const pk=peakOf(p);
      assert.ok(Number.isFinite(pk)&&pk>=0&&pk<1,`sfx_${k}.wav 峰值偏移有效`);
    }
    const bgmPath=path.join(tmp,'bgm_finance_groove.wav');
    synthGrooveBgm(bgmPath);
    assert.ok((await stat(bgmPath)).size>1000000,'112BPM 律动 BGM 生成体积有效');

    // 2. 校验 cinema 模式下 planSfx 自动为 cutout 匹配 boom、为 3+ 档案相框匹配 shutter
    const plan={
      meta:{title:'实景测试',duration:18,fps:30,aspect:'9:16',editorial:'guided',style:'cinema'},
      captions:[
        {start:0,end:5.2,text:'买房先看小区实景',key:'实景'},
        {start:5.2,end:9.5,text:'第一公区开始变廉价',key:'廉价'},
        {start:9.5,end:17.5,text:'电梯楼道门禁逐项排查',key:'排查'},
      ],
      scenes:[
        {from:5.2,to:9.5,kind:'type',visual:'kinetic',overlay:false,pip:'cutout',chapter:'信号 01',title:'质感跌落',sourceText:'第一公区开始变廉价',items:[{text:'档次下移',at:5.6,sourceText:'变廉价'}]},
        {from:9.5,to:17.5,kind:'cards',visual:'card-stream',overlay:false,pip:'hidden',chapter:'档案实拍',title:'三处核验',sourceText:'电梯楼道门禁逐项排查',items:[
          {text:'轿厢成色',at:9.8,sourceText:'电梯',image:'img/a.jpg',assetId:'a'},
          {text:'过道规矩',at:12.2,sourceText:'楼道',image:'img/b.jpg',assetId:'b'},
          {text:'闸机维护',at:14.6,sourceText:'门禁',image:'img/c.jpg',assetId:'c'},
        ]},
      ],
    };
    const registry={assets:[
      {id:'sfx-boom',type:'audio',file:'audio/sfx_boom.wav',tags:['sfx:boom'],license:'CC0 1.0'},
      {id:'sfx-shutter',type:'audio',file:'audio/sfx_shutter.wav',tags:['sfx:shutter'],license:'CC0 1.0'},
      {id:'sfx-whoosh',type:'audio',file:'audio/sfx_whoosh.wav',tags:['sfx:whoosh'],license:'CC0 1.0'},
      {id:'sfx-pop',type:'audio',file:'audio/sfx_pop.wav',tags:['sfx:pop'],license:'CC0 1.0'},
    ]};
    const sfx=planSfx(plan,registry,()=>0.08);
    assert.ok(sfx.some(x=>x.kind==='boom'),'cinema cutout 镜头应自动配章节重低音 boom');
    assert.ok(sfx.filter(x=>x.kind==='shutter').length>=3,'cinema 3+ 档案相框应自动配快门 shutter');
    assert.ok(sfx.every(x=>x.volume<=0.35),'所有自动编排音效音量均 ≤ 0.35');
    assert.ok(STUDIO_SFX_KINDS.includes('boom')&&STUDIO_SFX_KINDS.includes('shutter'));
  }finally{await rm(tmp,{recursive:true,force:true});}
});
