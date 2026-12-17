import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildPresenterTimeline,fullWindow,samplePresenter} from '../templates/renderer/presenterTimeline.ts';

const scenes=[{from:3,to:9.3,pip:'circle'},{from:9.3,to:16,pip:'circle'},{from:20,to:25,pip:'rect'},{from:25,to:30,pip:'hidden'},{from:30,to:40,pip:'circle'},{from:44,to:48,pip:'hidden',overlay:true},{from:50,to:55,pip:'circle'},{from:55,to:65,pip:'rect'},{from:68,to:75,pip:'hidden'},{from:75,to:85,pip:'rect'}];
const dock={circle:[656,238,220,220,110],rect:[630,205,230,286,28]};
const boundaries=[...new Set(scenes.flatMap(scene=>[scene.from,scene.to]))].sort((a,b)=>a-b);
const changes=buildPresenterTimeline(boundaries.map(at=>{
 const scene=scenes.find(scene=>at+.0001>=scene.from&&at+.0001<scene.to);
 return {at,target:!scene||scene.overlay?fullWindow():{kind:scene.pip,box:dock[scene.pip]||[0,0,1080,1920,0],opacity:scene.pip==='hidden'?0:1}};
}));
test('每次进入和退出的可见画面连续，不在边界跳变',()=>{
 for(const change of changes)for(const at of [change.start,change.at,change.end]){
  const a=samplePresenter(changes,at-.00001),b=samplePresenter(changes,at+.00001);
  if(Math.max(a.opacity,b.opacity)>.001)assert.ok(a.box.every((value,i)=>Math.abs(value-b.box[i])<.2),`矩形跳变 ${at}`);
  assert.ok(Math.abs(a.opacity-b.opacity)<.001,`透明度跳变 ${at}`);
 }
});
test('整期逐帧没有负尺寸、超调或超过画布',()=>{
 for(let frame=0;frame<4395;frame++){
  const {box:[x,y,w,h,r],opacity}=samplePresenter(changes,frame/30);
  assert.ok(w>=220&&w<=1080&&h>=220&&h<=1920);
  assert.ok(x>=0&&y>=0&&x+w<=1080.01&&y+h<=1920.01);
  assert.ok(r>=0&&r<=110&&opacity>=0&&opacity<=1);
 }
});
test('相邻同形小窗保持停靠，隐藏后再次出现不经过全屏',()=>{
 assert.equal(changes.some(change=>change.at===9.3),false);
 for(const change of changes.filter(change=>change.from.opacity<.001))assert.deepEqual(change.from.box,change.to.box);
 const at=samplePresenter(changes,12.5);assert.deepEqual(at.box,dock.circle);
});

test('横屏 16:9：人物窗在 1920×1080 画布内连续，不越界',()=>{
 const W=1920,H=1080,dockL={circle:[1580,110,240,240,120],rect:[1556,92,280,350,28]};
 const ch=buildPresenterTimeline(boundaries.map(at=>{
  const scene=scenes.find(scene=>at+.0001>=scene.from&&at+.0001<scene.to);
  return {at,target:!scene||scene.overlay?fullWindow(W,H):{kind:scene.pip,box:dockL[scene.pip]||[0,0,W,H,0],opacity:scene.pip==='hidden'?0:1}};
 }),[W,H]);
 for(let frame=0;frame<4395;frame++){
  const {box:[x,y,w,h,r],opacity}=samplePresenter(ch,frame/30,[W,H]);
  assert.ok(w>=240&&w<=W&&h>=240&&h<=H&&x>=0&&y>=0&&x+w<=W+.01&&y+h<=H+.01&&r>=0&&r<=120&&opacity>=0&&opacity<=1,`越界 ${frame}`);
 }
 for(const c of ch)for(const at of [c.start,c.at,c.end]){const a=samplePresenter(ch,at-.00001,[W,H]),b=samplePresenter(ch,at+.00001,[W,H]);if(Math.max(a.opacity,b.opacity)>.001)assert.ok(a.box.every((v,i)=>Math.abs(v-b.box[i])<.2));}
});
