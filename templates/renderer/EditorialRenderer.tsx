import React from "react";
import {AbsoluteFill, Img, cancelRender, continueRender, delayRender, interpolate, interpolateColors, useCurrentFrame, useVideoConfig} from "remotion";
import {samplePresenter} from "./presenterTimeline";
import {DEPTH,accentSize,guidedAnchor,guidedBoxes,planTiming,sceneLayout,titleSize,toneGlowAt,tunnelCard} from "./rules.mjs";
import {C,CLAMP,DUR,EASE,FROST_GRAIN,GOLD_TEXT,GRAIN,INK_TEXT,R,SMOOTH,TEXTURE_BG,UI_FONT,enter,frostedPill,mix,rgba,toneOf} from "./design";
import {Layout,layoutFor} from "./layout";
import {GuidedBoard,GuidedCardStream,GuidedChart,GuidedGraphic,footageTransform} from "./GuidedGraphics";
import type {BoardLayout,BoardTheme,ChartKind,FootageCamera,GuidedAnchor,GuidedVisual} from "./GuidedGraphics";
import {Glyph,MgDef,iconFor,mgFor,mgPicks,numberOf,ordinalOf} from "./semantics";
import {Ambient,Badge,CountCtx,CountText,Foreground,Icon,Ring} from "./ornaments";
import {CompareHero,DataHero,DepthTunnel,ImageCarousel,MediaHero,QuoteBar,Slide,carouselIndex} from "./cards";
import {createXiaoLinRenderer} from "./XiaoLinRenderer";
import {createCinemaRenderer} from "./CinemaRenderer";

const fonts=new Map<string,Promise<void>>();
function useLocalFont(url:string){
  const [handle]=React.useState(()=>delayRender("加载本地中文字体"));
  React.useEffect(()=>{
    if(!fonts.has(url))fonts.set(url,new FontFace("Puhui", `url(${url})`, {weight:"100 900"}).load().then(font=>{document.fonts.add(font);}));
    fonts.get(url)!.then(()=>continueRender(handle)).catch(cancelRender);
    return()=>continueRender(handle);
  },[url,handle]);
}
export type Placement={x:number;y:number;scale:number};
type Item={text:string;at:number;glyph?:Glyph;label?:string;assetId?:string;image?:string;video?:string;videoStart?:number;crop?:string;sourceText:string};
export type IntroSpec={from:number;to:number;badge?:string;headline:string;subline?:string;accent?:string};
export type FollowCtaSpec={from:number;to:number;clickAt:number;name:string;sub?:string;buttonText?:string;doneText?:string};
export type EditorialScene={from:number;to:number;visual?:GuidedVisual;anchor?:GuidedAnchor;boardTheme?:BoardTheme;boardLayout?:BoardLayout;chartKind?:ChartKind;pipDock?:"top-right"|"top-left";chapter?:string;transition?:"whip"|"shutter"|"zoom"|"flash"|"split"|"tilt";frameMode?:"monitor"|"full";tone?:"gold"|"ice"|"teal"|"ember"|"violet";bgImage?:string;bgVideo?:string;camera?:FootageCamera;framing?:"detail"|"wide"|"portrait";kind:"type"|"cards"|"sticker"|"band"|"compare"|"focus";title?:string;accent?:string;sourceText:string;pip:"circle"|"rect"|"pill"|"split"|"cutout"|"hidden";overlay?:boolean;assetId?:string;image?:string;video?:string;videoStart?:number;crop?:string;items:Item[];summary?:Item;placement?:Placement;presenter?:{x:number;y:number};slides?:Slide[]};
export type EditorialPlan={meta:{editorial?:"guided";style?:"cinema"|"xiaolin"|"frosted";title?:string;fps:number;duration:number;font?:string;aspect?:"9:16"|"16:9";aspectSource?:"auto"|"manual";orientation?:"portrait"|"landscape";sourceSize?:number[];sourceRotation?:number;backdrop?:"auto"|"scene"|"texture"|"blur"|"gradient"|"image";subtitle?:{x:number;y:number;width:number};faceBox?:number[];faceCenterY?:number;captionStyle?:"finance"|"classic";intro?:IntroSpec;followCta?:FollowCtaSpec};background?:string;scenes:EditorialScene[];captions:{start:number;end:number;text:string;key?:string}[];music?:{file:string;volume:number};sfx?:{at:number;file:string;volume:number}[]};
export {layoutFor};
export function createEditorialRenderer(plan:EditorialPlan, assetBase:string, sourceFrameBase:string, hasMatte=true){
if(plan.meta.style==="cinema")return createCinemaRenderer(plan,assetBase,sourceFrameBase,hasMatte);
if(plan.meta.style==="xiaolin")return createXiaoLinRenderer(plan,assetBase,sourceFrameBase);
const L:Layout=layoutFor(plan.meta.aspect),W=L.W,H=L.H,fs=(n:number)=>Math.round(n*L.fontScale),CANVAS:[number,number]=[W,H];
const mediaFile=(file:string)=>`${assetBase}/${file.split("/").map(encodeURIComponent).join("/")}`;
const scenes=plan.scenes;
const dock=L.dock;
// 统一时间规划（rules.mjs，规划检查共用）：人物窗状态与缩放、接力转场、内容进退场时间窗（人物窗让出包络+24px 后才进场、
// 放大碰到包络前退场完毕）、子项出场、轮播片（≤5 张）、色调轮换。
const timing=planTiming(plan);
const presenterChanges=timing.changes;
const ST=new Map(timing.scenes.map(s=>[s.scene as EditorialScene,s]));
const st=(scene:EditorialScene)=>ST.get(scene)!;
const HALF=DUR.handoff/2;
const morphAt=(time:number)=>presenterChanges.find(change=>Math.abs(change.at-time)<.001&&change.morph);
const contentStart=(scene:EditorialScene)=>st(scene).start;
const contentEnd=(scene:EditorialScene)=>st(scene).end;
const itemAt=(scene:EditorialScene,i:number)=>st(scene).items[i];
const LAYOUTS=new Map(timing.scenes.map(s=>[s.scene as EditorialScene,sceneLayout(L,s,timing)]));
const lay=(scene:EditorialScene)=>LAYOUTS.get(scene)!;
const toneFor=(scene:EditorialScene)=>{const k=st(scene).tone;return toneOf(k==="duo"?"gold":k);};
function frameSource(asset:string,time:number){
  return `${sourceFrameBase}?asset=${encodeURIComponent(asset)}&frame=${Math.max(0,Math.round(time*plan.meta.fps))}`;
}
const gradientText=(fill:string):React.CSSProperties=>({backgroundImage:fill,WebkitBackgroundClip:"text",backgroundClip:"text",color:"transparent",WebkitTextFillColor:"transparent"});

const Reveal:React.FC<{text:string;t:number;at:number;fill?:string;style?:React.CSSProperties;rise?:number}>=({text,t,at,fill=INK_TEXT,style,rise=.55})=> <span style={{display:"inline-block",whiteSpace:"nowrap",...style}}>
  {[...text].map((ch,i)=>{const p=enter(t,at+i*DUR.stagger,DUR.enter);return <span key={i} style={{display:"inline-block",...gradientText(fill),opacity:p,transform:`translate3d(0,${(1-p)*rise}em,0)`,filter:p<.999?`blur(${(1-p)*7}px)`:undefined,paddingBottom:".06em"}}>{ch===" "?"\u00a0":ch}</span>;})}
</span>;
// 含数字的文字：整体揭示 + 数字计数；否则逐字揭示。
const Words:React.FC<{text:string;t:number;at:number;fill?:string}>=({text,t,at,fill=INK_TEXT})=>numberOf(text)&&!(numberOf(text) as {chinese?:boolean}).chinese?<span style={{display:"inline-block",whiteSpace:"nowrap",opacity:enter(t,at,.3),transform:`translateY(${(1-enter(t,at))*.4}em)`}}><CountText text={text} t={t} at={at} fill={fill}/></span>:<Reveal text={text} t={t} at={at} fill={fill}/>;
const Photo:React.FC<{image?:string;crop?:string;scale?:number;dy?:number;style?:React.CSSProperties}>=({image,crop,scale=1,dy=0,style})=> image?<Img src={mediaFile(image)} style={{width:"100%",height:"100%",objectFit:"cover",objectPosition:crop||"50% 50%",transform:`translate3d(0,${dy}px,0) scale(${scale})`,...style}}/>:<div style={{width:"100%",height:"100%",background:TEXTURE_BG,...style}}/>;
// 实景媒体：有视频用视频（渲染时逐帧取画面），否则用图片；视频从镜头开始播放。
const Media:React.FC<{image?:string;video?:string;from:number;videoStart?:number;t:number;crop?:string;scale?:number;dy?:number}>=({image,video,from,videoStart=0,t,crop,scale=1,dy=0})=>{
  if(!video)return <Photo image={image} crop={crop} scale={scale} dy={dy}/>;
  const st:React.CSSProperties={width:"100%",height:"100%",objectFit:"cover",objectPosition:crop||"50% 50%",transform:`translate3d(0,${dy}px,0) scale(${scale})`};
  return <Img src={frameSource(video,Math.max(0,t-from)+videoStart)} style={st}/>;
};

// MG 信息块组：按本镜文字自动挑选（semantics.ts MG_LIBRARY），错峰弹入；不加字，数值只读原文。
const picksOf=(texts:(string|undefined)[],max:number,skip:string[]=[])=>mgPicks(texts,max,skip);
const sceneTexts=(scene:EditorialScene)=>[...scene.items.map(i=>i.text),scene.title,...scene.items.map(i=>i.sourceText),scene.sourceText];
const asSlide=(x:{text?:string;image?:string;video?:string;videoStart?:number;crop?:string;at?:number;sourceText?:string;label?:string},at:number):Slide=>({text:x.text,image:x.image,video:x.video,videoStart:x.videoStart,crop:x.crop,at,sourceText:x.sourceText,label:x.label});
const sceneMedia=(scene:EditorialScene):Slide=>({image:scene.image||plan.background,video:scene.video,videoStart:scene.videoStart,crop:scene.crop,at:contentStart(scene),text:scene.items.at(-1)?.text});
// 轮播片：子项有实景的用子项；否则用镜头级实景。额外 slides 按时间均匀插在本镜内。
const carouselSlides=(scene:EditorialScene)=>{
  const start=contentStart(scene),out:Slide[]=[],seen=new Set<string>();
  const add=(s:Slide)=>{const k=s.video||s.image;if(!k||seen.has(k))return;seen.add(k);out.push({...s,at:s.at??start+.25});};
  scene.items.filter(it=>it.image||it.video).forEach(it=>add(asSlide(it,itemAt(scene,scene.items.indexOf(it)))));
  (scene.slides||[]).filter(s=>s.image||s.video).forEach(s=>add(asSlide(s,s.at??start+.25)));
  if(!out.length)add(sceneMedia(scene));
  return out.sort((a,b)=>a.at-b.at);
};
// 标题：相邻接力时金色短条常驻不动，旧标题向上滚出、新标题从下滚入，交接在分界点。
// 标题：接力时旧标题先向上滚出、新标题再从下滚入（顺序交接，不重叠），交接点在分界处。
const Heading:React.FC<{scene:EditorialScene;t:number}>=({scene,t})=>{
  if(!scene.title&&!scene.accent)return null;
  const s=st(scene),rin=s.relayIn,rout=s.relayOut,at=s.start,tone=toneFor(scene);
  const inP=rin?SMOOTH((t-rin.at)/HALF):1,outP=rout?SMOOTH((t-(rout.at-HALF))/HALF):0;
  const size=titleSize(L,scene.title);
  return <div data-layout="heading" style={{position:"absolute",left:L.heading.x,top:L.heading.y,width:L.heading.w}}>
    <div style={{overflow:"hidden",paddingBottom:8,marginBottom:-8}}>
      <div style={{transform:`translateY(${(1-inP)*110-outP*110}%)`,opacity:Math.min(inP,1-outP)}}>
        {scene.title&&<div style={{fontSize:size,fontWeight:900,lineHeight:1.12,letterSpacing:-1,whiteSpace:"nowrap",filter:"drop-shadow(0 10px 22px rgba(0,0,0,.45))"}}>{rin?<span style={gradientText(INK_TEXT)}>{scene.title}</span>:<Reveal text={scene.title} t={t} at={at+.06}/>}</div>}
        {scene.accent&&<div style={{fontSize:accentSize(L),lineHeight:1.2,marginTop:12,whiteSpace:"nowrap"}}><Reveal text={scene.accent} t={t} at={at+.2} fill={tone.text}/></div>}
      </div>
    </div>
  </div>;
};
const tonesOf=(scene:EditorialScene)=>st(scene).slideTones.map(k=>toneOf(k));
const ImageCards:React.FC<{scene:EditorialScene;t:number}>=({scene,t})=>{
  const s=st(scene),l=lay(scene),defFor=(sl:Slide)=>picksOf([sl.text,sl.sourceText],1,["podium"])[0];
  if(s.mode==="carousel")return <ImageCarousel L={L} layouts={l.slides!} tones={tonesOf(scene)} t={t} from={scene.from} Media={Media} slides={s.slides as Slide[]} Words={Words} defFor={defFor}/>;
  // 只有一张实景时退回一张媒体大卡，避免再摊成小方块。
  const last=scene.items.at(-1);
  return <MediaHero L={L} layout={l} tone={toneFor(scene)} t={t} at={s.start} from={scene.from} Media={Media} media={sceneMedia(scene)} text={last?.text} def={picksOf(sceneTexts(scene),1)[0]} Words={Words}/>;
};
const TypeScene:React.FC<{scene:EditorialScene;t:number}>=({scene,t})=>{
  const at=contentStart(scene),items=scene.items.map((it,i)=>({text:it.text,at:itemAt(scene,i)}));
  if(scene.overlay)return <QuoteBar layout={lay(scene)} tone={toneFor(scene)} t={t} start={contentStart(scene)} items={items} Words={Words}/>;
  const media=asSlide({image:scene.image||plan.background,video:scene.video,videoStart:scene.videoStart,crop:scene.crop},at);
  const def=picksOf([scene.items.at(-1)?.text,scene.items.at(-1)?.sourceText,...sceneTexts(scene)],1)[0];
  return <DataHero L={L} layout={lay(scene)} tone={toneFor(scene)} t={t} at={at} from={scene.from} Media={Media} media={media} items={items} def={def} Words={Words}/>;
};
const Stickers:React.FC<{scene:EditorialScene;t:number}>=({scene,t})=>{
  const marks=st(scene).marks;
  const items=scene.items.map((it,i)=>({text:it.text,at:itemAt(scene,i),ok:marks?.[i]}));
  return <QuoteBar layout={lay(scene)} tone={toneFor(scene)} t={t} start={contentStart(scene)} items={items} Words={Words}/>;
};
const Compare:React.FC<{scene:EditorialScene;t:number}>=({scene,t})=>{
  const [a,b]=scene.items,aAt=itemAt(scene,0),bAt=b?itemAt(scene,1):aAt+1;
  if(!a)return null;
  return <CompareHero L={L} layout={lay(scene)} t={t} aAt={aAt} bAt={bAt} from={scene.from} Media={Media} a={asSlide(a,aAt)} b={b?asSlide(b,bAt):undefined} Words={Words}/>;
};
const Broll:React.FC<{scene:EditorialScene;t:number}>=({scene,t})=>{
  const s=st(scene),l=lay(scene),defFor=(sl:Slide)=>picksOf([sl.text,sl.sourceText,scene.sourceText],1)[0];
  if(s.mode==="tunnel")return <DepthTunnel L={L} layouts={l.slides!} tones={tonesOf(scene)} card={tunnelCard(L)} t={t} from={scene.from} Media={Media} slides={s.slides as Slide[]} Words={Words} defFor={defFor}/>;
  return <MediaHero L={L} layout={l} tone={toneFor(scene)} t={t} at={s.start} from={scene.from} Media={Media} media={sceneMedia(scene)} text={scene.items[0]?.text} def={picksOf(sceneTexts(scene),1)[0]} Words={Words}/>;
};
const Focus:React.FC<{scene:EditorialScene;t:number}>=({scene,t})=>{
  const item=scene.items.filter((_,i)=>t>=itemAt(scene,i)).at(-1)??scene.items[0];
  const at=item?itemAt(scene,scene.items.indexOf(item)):contentStart(scene);
  const def=picksOf([item?.text,item?.sourceText,scene.sourceText],1)[0];
  return <MediaHero L={L} layout={lay(scene)} tone={toneFor(scene)} t={t} at={contentStart(scene)} textAt={at} from={scene.from} Media={Media} media={sceneMedia(scene)} text={item?.text} def={def} Words={Words}/>;
};
const SceneBackdrop:React.FC<{scene:EditorialScene;t:number}>=({scene,t})=>{
  const i=SMOOTH((t-(scene.from-HALF))/DUR.handoff),o=SMOOTH((t-(scene.to-HALF))/DUR.handoff);
  return <AbsoluteFill style={{opacity:i*(1-o)}}>
    <AbsoluteFill style={scene.kind==="band"?{filter:"blur(30px) brightness(.58) saturate(.85)",transform:"scale(1.2)"}:{overflow:"hidden",transform:`scale(${mix(1.08,1,i)*mix(1,1.05,o)})`}}><Media image={scene.image} video={scene.kind==="focus"?scene.video:undefined} videoStart={scene.videoStart} from={scene.from} t={t} crop={scene.crop} scale={1.1-enter(t,scene.from,scene.to-scene.from+.4,EASE.move)*.06}/></AbsoluteFill>
    <AbsoluteFill style={{background:scene.kind==="band"?"linear-gradient(180deg,rgba(16,13,10,.55),rgba(16,13,10,.2) 45%,rgba(8,6,4,.92))":L.aspect==="16:9"?"linear-gradient(90deg,rgba(12,10,8,.9) 0%,rgba(12,10,8,.45) 45%,rgba(12,10,8,.1) 70%),linear-gradient(180deg,rgba(12,10,8,.5),transparent 30%,transparent 70%,rgba(12,10,8,.8))":"linear-gradient(180deg,rgba(12,10,8,.82) 0%,rgba(12,10,8,.18) 34%,rgba(12,10,8,.12) 50%,rgba(12,10,8,.78) 74%,rgba(12,10,8,.94) 100%)"}}/>
  </AbsoluteFill>;
};
// 镜头内容：标题与主体分开运动。接力为顺序交接：旧镜头在分界前半拍推走/后退淡出，新镜头在分界后半拍推入/由远及近，
// 两张大卡不同时出现；人物窗放大前内容向前「穿越」淡出（缩放只 3.5%），全部用同一条 SMOOTH 缓动。
const GuidedFootage:React.FC<{scene:EditorialScene;t:number;chainedIn:boolean}>=({scene,t,chainedIn})=>{
  const duration=Math.max(.1,scene.to-scene.from);
  const inP=SMOOTH((t-scene.from+.24)/.38),outP=1-SMOOTH((t-scene.to+.05)/.82);
  const p=inP*outP;
  if((!scene.video&&!scene.image)||p<=.001)return null;
  const tone=toneFor(scene);
  const detail=scene.framing==="detail"&&L.aspect==="16:9";
  const portrait=scene.framing==="portrait"&&L.aspect==="16:9";
  const splitV=L.aspect==="9:16"&&scene.pip==="split";
  const reframed=Math.min(Math.max(t,scene.from),scene.to-.08);
  const camTf=footageTransform(scene.camera,(reframed-scene.from)/duration);
  // 进出场电影感微缩放 + 轻去模糊过渡；连续实拍切换时叠加轻微横向推进与暖金掠光
  const transScale=mix(chainedIn?1.08:1.06,1,inP)*mix(1.04,1,outP);
  const transDx=chainedIn?mix(58,0,inP):0;
  const wipePct=chainedIn?Math.round(mix(100,0,inP)):0;
  const flashP=interpolate(t,[scene.from-.16,scene.from+.34],[0,1],{...CLAMP,easing:EASE.move});
  const flashOp=Math.sin(flashP*Math.PI)*.4;

  return <AbsoluteFill style={{opacity:p,background:C.bg,overflow:"hidden",clipPath:chainedIn&&inP<.99?`polygon(0 0, ${100-wipePct}% 0, ${Math.max(0,108-wipePct)}% 100%, 0 100%)`:undefined}}>
    {/* portrait / detail / splitV 使用同源代表图极度虚化铺底，消除死黑同时不额外解码第二路视频流 */}
    {(portrait||detail||splitV)&&<AbsoluteFill style={{overflow:"hidden",transform:`scale(${mix(1.2,1.28,SMOOTH((reframed-scene.from)/duration))})`,filter:`blur(${portrait||splitV?24:20}px) brightness(.40) saturate(1.12)`}}>
      <Photo image={scene.image} crop={scene.crop}/>
      <AbsoluteFill style={{background:`radial-gradient(ellipse at 50% 60%,${rgba(tone.glow,.20)},rgba(10,12,14,.80) 74%)`}}/>
    </AbsoluteFill>}

    {/* 主实拍画框：支持全幅、右侧景深羽化、竖屏电影圆角画框、9:16 上下分屏实景窗 */}
    <AbsoluteFill style={{
      left:splitV?68:portrait?"46%":detail?"26%":0,
      top:splitV?654:portrait?"7%":0,
      right:portrait||splitV?undefined:0,
      width:splitV?812:portrait?"36%":"auto",
      height:splitV?704:portrait?"84%":"100%",
      overflow:"hidden",
      borderRadius:portrait||splitV?28:0,
      border:portrait||splitV?`1.5px solid ${rgba(tone.glow,.45)}`:undefined,
      boxShadow:portrait||splitV?`0 32px 72px -18px rgba(0,0,0,.82),0 0 44px ${rgba(tone.glow,.20)},inset 0 1px 0 rgba(255,255,255,.35)`:undefined,
      WebkitMaskImage:detail?"linear-gradient(90deg,transparent 0%,#000 22%)":undefined,
      maskImage:detail?"linear-gradient(90deg,transparent 0%,#000 22%)":undefined,
      transform:`translate3d(${transDx.toFixed(1)}px,0,0) scale(${transScale.toFixed(4)})`,
    }}>
      <AbsoluteFill style={{transform:camTf,transformOrigin:"54% 48%"}}>
        <Media {...scene} from={scene.from} t={reframed}/>
      </AbsoluteFill>
    </AbsoluteFill>

    {/* 电影感暗角与色调光晕，托出左下角 MG 卡和字幕 */}
    <AbsoluteFill style={{background:L.aspect==="16:9"
      ?`linear-gradient(80deg,rgba(12,10,8,.76) 0%,rgba(12,10,8,.22) 48%,transparent 74%),linear-gradient(0deg,rgba(10,8,6,.72) 0%,transparent 36%),radial-gradient(760px 520px at 14% 82%,${rgba(tone.glow,.15)},transparent 68%)`
      :`linear-gradient(0deg,rgba(10,8,6,.82) 0%,rgba(10,8,6,.2) 44%,transparent 70%)`}}/>

    {/* 转场暖金/色调掠光（Light Sweep），增强镜头衔接动感 */}
    {flashOp>.01&&<AbsoluteFill style={{pointerEvents:"none",mixBlendMode:"screen",opacity:flashOp}}>
      <div style={{position:"absolute",top:-120,bottom:-120,width:"42%",left:`${mix(-48,128,flashP)}%`,transform:"skewX(-18deg)",background:`linear-gradient(90deg,transparent,${rgba(tone.glow,.55)} 45%,rgba(255,248,232,.52) 52%,transparent)`,filter:"blur(26px)"}}/>
    </AbsoluteFill>}
  </AbsoluteFill>;
};
const SceneContent:React.FC<{scene:EditorialScene;t:number}>=({scene,t})=>{
  if(scene.visual){
    const s=st(scene);
    const anchor=guidedAnchor(scene) as GuidedAnchor;
    return <CountCtx.Provider value={s.countDeadline}>
      <GuidedGraphic visual={scene.visual} anchor={anchor} boardTheme={scene.boardTheme} boardLayout={scene.boardLayout} title={scene.title} image={scene.image?mediaFile(scene.image):undefined} t={t} boxes={guidedBoxes(L,scene,plan.meta.faceBox as [number,number,number,number]|undefined)} tone={toneFor(scene)} start={s.start} end={s.end} cues={scene.items.map((item,i)=>({...item,at:s.items[i]}))}/>
    </CountCtx.Provider>;
  }
  const s=st(scene),rin=s.relayIn,rout=s.relayOut,end=s.end,zoomOut=!rout&&!scene.overlay&&!!morphAt(scene.to)&&morphAt(scene.to)!.to.kind==="full";
  const [vx,vy]=L.relay;
  let tf="",op=1,blur=0,inOp=1,exitOp=1,exitBlur=0;
  if(rin){const r=SMOOTH((t-rin.at)/HALF);op*=r;inOp=r>0?1:0;if(rin.style==="push")tf+=`translate3d(${(1-r)*vx}px,${(1-r)*vy}px,0) `;else{tf+=`scale(${mix(1+DEPTH,1,r)}) `;blur+=(1-r)*8;}}
  else{inOp=enter(t,s.start,.24);op*=inOp;}
  if(rout){const q=SMOOTH((t-(rout.at-HALF))/HALF);op*=1-q;exitOp=q<1?1:0;if(rout.style==="push")tf+=`translate3d(${-q*vx}px,${-q*vy}px,0) `;else{tf+=`scale(${mix(1,1-DEPTH,q)}) `;blur+=q*8;}}
  else{const q=interpolate(t,[end-DUR.exit,end],[0,1],{...CLAMP,easing:zoomOut?SMOOTH:EASE.exit});exitOp=1-q;exitBlur=q*6;op*=1-q;if(zoomOut){tf+=`scale(${mix(1,1+DEPTH,q)}) `;blur+=q*8;}else{tf+=`translate3d(0,${-q*22}px,0) `;blur+=q*6;}}
  const place=scene.placement?`translate(${scene.placement.x}px,${scene.placement.y}px) scale(${scene.placement.scale})`:"";
  const headOp=inOp*exitOp;
  const box=s.mode==="quote"?lay(scene).box:L.hero,[cx,cy]=[box[0]+box[2]/2,box[1]+box[3]/2];
  if(op<=.001&&headOp<=.001)return null;
  return <AbsoluteFill data-layout="scene-group" style={{transform:place||undefined,transformOrigin:"0 0"}}>
    {!scene.overlay&&<AbsoluteFill style={{opacity:headOp,filter:exitBlur>.01?`blur(${exitBlur}px)`:undefined}}><Heading scene={scene} t={t}/></AbsoluteFill>}
    <AbsoluteFill style={{opacity:op,transform:tf||undefined,transformOrigin:`${cx}px ${cy}px`,filter:blur>.01?`blur(${blur}px)`:undefined}}>
      <CountCtx.Provider value={s.countDeadline}>{scene.kind==="cards"?<ImageCards scene={scene} t={t}/>:scene.kind==="sticker"?<Stickers scene={scene} t={t}/>:scene.kind==="band"?<Broll scene={scene} t={t}/>:scene.kind==="compare"?<Compare scene={scene} t={t}/>:scene.kind==="focus"?<Focus scene={scene} t={t}/>:<TypeScene scene={scene} t={t}/>}</CountCtx.Provider>
    </AbsoluteFill>
  </AbsoluteFill>;
};
const SourceLayer:React.FC<{t:number;style:React.CSSProperties;show:boolean}>=({t,style,show})=>
  show?<Img src={frameSource("source",t)} style={style}/>:null;
// 底板（meta.backdrop）：auto 默认——有 plan.background（每期按文案上网找的实景）就虚化压暗、暖调铺底；没有就退回暖黑质感底。
// scene 强制实景铺底；texture 暖黑炭灰+金色柔光+颗粒；blur 原片极度模糊只留色调。旧值 gradient=texture、image=scene。
const mode=(()=>{const m=plan.meta.backdrop||"auto";if(m==="gradient")return "texture";if(m==="image")return "scene";if(m==="auto")return plan.background?"scene":"texture";if(m==="scene"&&!plan.background)return "texture";return m;})();
const Backdrop:React.FC<{t:number;amount:number;glow:readonly number[]}>=({t,amount,glow})=> <AbsoluteFill style={{background:C.bg}}>
  <AbsoluteFill style={{background:TEXTURE_BG}}/>
  {mode==="scene"&&<AbsoluteFill style={{overflow:"hidden"}}><Img src={mediaFile(plan.background!)} style={{width:"100%",height:"100%",objectFit:"cover",filter:"blur(10px) sepia(.16) saturate(.7) brightness(.52) contrast(1.06)",transform:`scale(${1.14+t/plan.meta.duration*.08}) translate3d(${Math.sin(t*.05)*14}px,${-t*.8}px,0)`}}/>
    <AbsoluteFill style={{background:`linear-gradient(180deg,rgba(20,14,8,.52) 0%,rgba(16,12,8,.22) 38%,rgba(14,10,6,.4) 64%,rgba(10,8,6,.9) 100%),radial-gradient(900px 700px at 18% 10%,${rgba(glow,.18)},transparent 65%)`}}/>
    <AbsoluteFill style={{background:rgba(glow,.16),mixBlendMode:"color"}}/></AbsoluteFill>}
  {mode==="blur"&&<AbsoluteFill style={{opacity:amount,filter:"blur(110px) brightness(.62) saturate(.65) sepia(.12)",transform:"scale(2.6)"}}><SourceLayer t={t} show={amount>.001} style={{width:"100%",height:"100%",objectFit:"cover"}}/></AbsoluteFill>}
  <Ambient t={t} W={W} H={H} amount={amount} glow={glow}/>
  <AbsoluteFill style={{backgroundImage:GRAIN,backgroundSize:"260px 260px",backgroundPosition:`${(Math.floor(t*12)%5)*53}px ${(Math.floor(t*12)%7)*37}px`,opacity:.11}}/>
  <AbsoluteFill style={{boxShadow:`inset 0 0 ${Math.round(Math.min(W,H)*.24)}px rgba(0,0,0,.55)`}}/>
</AbsoluteFill>;
// 真人全屏动态运镜（只在全屏状态生效，缩窗时平滑归零，不改变人物窗外框）：
// 温和呼吸微推拉 + 按锚点方向智能平衡构图（左图右移/右图左移/双侧居中）+ 印章/金句干脆 Jump-Zoom 推镜。
const presenterCamera=(t:number,fullWeight:number)=>{
  if(fullWeight<=.001)return {scale:1,dx:0,dy:0,shadeLeft:0,shadeRight:0};
  const breathe=1.018+Math.sin(t*.42)*.016;
  let emphasis=0,panX=0,shadeLeft=0,shadeRight=0;
  for(const sc of scenes){
    if(!sc.overlay||!sc.visual)continue;
    const s=st(sc);
    const punchy=sc.visual==="stamp"||sc.visual==="kinetic";
    const inDur=punchy?.26:.58;
    const a=SMOOTH((t-(s.start-(punchy?.04:.18)))/inDur),b=1-SMOOTH((t-(s.end-.36))/.52);
    const w=Math.max(0,Math.min(a,b));
    if(w<=.001)continue;
    const boost=punchy?.052:(sc.visual==="merge"||sc.visual==="note"||sc.visual==="stat"||sc.visual==="combo"?.04:.028);
    const cueBoost=sc.visual==="merge"&&s.items[2]?SMOOTH((t-s.items[2])/.45)*.02:0;
    emphasis=Math.max(emphasis,(boost+cueBoost)*w);
    const anc=guidedAnchor(sc);
    if(anc==="split"){
      shadeLeft=Math.max(shadeLeft,w*.85);
      shadeRight=Math.max(shadeRight,w*.85);
    }else if(anc==="right"||anc==="shoulder-right"){
      if(L.aspect==="16:9")panX=-14*w;
      shadeRight=Math.max(shadeRight,w);
    }else{
      if(L.aspect==="16:9")panX=14*w;
      shadeLeft=Math.max(shadeLeft,w);
    }
  }
  const scale=mix(1,breathe+emphasis,fullWeight);
  const dx=panX*fullWeight;
  const dy=Math.sin(t*.28)*4*fullWeight;
  return {scale,dx,dy,shadeLeft:shadeLeft*fullWeight,shadeRight:shadeRight*fullWeight};
};
const Presenter:React.FC<{t:number}>=({t})=>{
  const state=samplePresenter(presenterChanges,t,CANVAS);
  const [left,top,width,height,radius]=state.box;
  const minDockW=Math.min(dock.circle[2],dock.rect[2],dock.pill[2]);
  const ring=interpolate(width,[minDockW,W],[1,0],CLAMP);
  const cam=presenterCamera(t,1-ring);
  const baseScale=Math.max(width/W,height/H);
  // 分屏/横框裁切时保持人物面部居中，不切头、不偏移
  const faceCenterY=plan.meta.faceCenterY??.42;
  const effScale=baseScale*cam.scale;
  const videoX=(width-W*effScale)*.5+cam.dx;
  const rawVideoY=height*.46-H*effScale*faceCenterY+cam.dy;
  const minVideoY=height-H*effScale;
  const videoY=Math.max(minVideoY,Math.min(0,rawVideoY));
  const layout=width<W*.9&&height<H*.9?"presenter":"presenter-transition";
  const isSplitOrCard=state.kind==="split"||state.kind==="rect"||state.kind==="pill";
  const videoStyle:React.CSSProperties={position:"absolute",left:0,top:0,width:W,height:H,objectFit:"cover",transformOrigin:"0 0",transform:`translate3d(${videoX}px,${videoY}px,0) scale(${effScale})`,willChange:"transform",backfaceVisibility:"hidden"};
  return <div data-layout={layout} data-window-state={state.kind} style={{position:"absolute",left:0,top:0,width,height,transform:`translate3d(${left}px,${top}px,0)`,opacity:state.opacity,borderRadius:radius,boxShadow:`0 ${26*ring}px ${54*ring}px rgba(0,0,0,${.58*ring}),0 0 ${32*ring}px rgba(156,196,240,.16),0 0 ${58*ring}px rgba(232,194,122,.28)`,willChange:"transform,opacity"}}>
    <div style={{position:"absolute",inset:-(isSplitOrCard?3:4)*ring,borderRadius:radius+(isSplitOrCard?3:4),opacity:ring,background:`conic-gradient(from ${125+t*24}deg,${C.gold},#FFF4D6 14%,${C.goldDeep} 32%,#5A4626 46%,${C.gold} 62%,#FFF8E5 76%,${C.ice} 84%,${C.gold})`}}/>
    <div style={{position:"absolute",inset:0,borderRadius:radius,overflow:"hidden",background:C.bg}}><SourceLayer t={t} show={state.opacity>.001} style={videoStyle}/>
      {/* 全屏时的轻影院上下边缘渐暗，突出片头大字、胸口MG与字幕层次 */}
      {ring<.2&&L.aspect==="9:16"&&<div style={{position:"absolute",inset:0,pointerEvents:"none",opacity:1-ring*5,background:"linear-gradient(180deg,rgba(10,12,15,.48) 0%,transparent 24%,transparent 64%,rgba(10,12,15,.56) 100%)"}}/>}
      {/* 按当前 MG 锚点智能压暗对应侧背景，把玻璃卡片/无框大字与主播主体立体托出 */}
      {cam.shadeLeft>.01&&<div style={{position:"absolute",inset:0,pointerEvents:"none",opacity:cam.shadeLeft,background:L.aspect==="16:9"?"linear-gradient(90deg,rgba(12,10,8,.56) 0%,rgba(12,10,8,.26) 30%,transparent 50%)":"linear-gradient(0deg,rgba(12,10,8,.52) 0%,transparent 46%)"}}/>}
      {cam.shadeRight>.01&&L.aspect==="16:9"&&<div style={{position:"absolute",inset:0,pointerEvents:"none",opacity:cam.shadeRight,background:"linear-gradient(270deg,rgba(12,10,8,.56) 0%,rgba(12,10,8,.26) 30%,transparent 50%)"}}/>}
      <div style={{position:"absolute",inset:0,borderRadius:radius,boxShadow:`inset 0 1.5px 0 rgba(255,255,255,${.36*ring})`}}/></div>
  </div>;
};
// 片头主画面主题包装（突出核心主题，位于竖屏上方留白区，绝不压脸）
const IntroHero:React.FC<{t:number}>=({t})=>{
  const intro=plan.meta.intro;
  if(!intro||t<intro.from-.05||t>intro.to+.4)return null;
  const inP=enter(t,intro.from,.48,EASE.out);
  const outP=1-interpolate(t,[intro.to-.35,intro.to],[0,1],{...CLAMP,easing:EASE.exit});
  const op=inP*outP;
  if(op<=.001)return null;
  const barP=enter(t,intro.from+.18,.6,EASE.out);
  const subP=enter(t,intro.from+.22,.46,EASE.out);
  const isPort=L.aspect==="9:16";
  return <div style={{
    position:"absolute",left:isPort?56:88,top:isPort?198:88,width:isPort?820:640,zIndex:34,pointerEvents:"none",
    opacity:op,transform:`translate3d(0,${(1-inP)*22+(1-outP)*-18}px,0)`,
    display:"flex",flexDirection:"column",alignItems:isPort?"center":"flex-start",textAlign:isPort?"center":"left",gap:12,
  }}>
    {intro.badge&&<div style={{
      display:"inline-flex",alignItems:"center",gap:10,padding:"8px 20px",borderRadius:99,
      background:"linear-gradient(138deg,rgba(46,118,98,.72) 0%,rgba(16,28,25,.82) 100%)",
      backdropFilter:"blur(14px) saturate(150%)",WebkitBackdropFilter:"blur(14px) saturate(150%)",
      border:"1px solid rgba(126,232,200,.58)",
      boxShadow:"0 12px 28px rgba(0,0,0,.48),0 0 24px rgba(82,208,168,.26),inset 0 1px 0 rgba(255,255,255,.38)",
      color:"#C8FFEE",fontSize:isPort?24:22,fontWeight:900,letterSpacing:2,
    }}>
      <span style={{width:9,height:9,borderRadius:"50%",background:"#7EE8C8",boxShadow:"0 0 12px #7EE8C8"}}/>
      {intro.badge}
    </div>}
    <div style={{
      padding:"16px 28px 18px",borderRadius:24,position:"relative",overflow:"hidden",
      background:"linear-gradient(148deg,rgba(22,26,32,.64) 0%,rgba(12,15,18,.78) 100%)",
      backdropFilter:"blur(16px) saturate(148%)",WebkitBackdropFilter:"blur(16px) saturate(148%)",
      border:"1.5px solid rgba(232,194,122,.48)",
      boxShadow:"0 24px 52px -12px rgba(0,0,0,.68),0 0 36px rgba(232,194,122,.22),inset 0 1.5px 0 rgba(255,252,245,.42)",
    }}>
      <div style={{position:"absolute",inset:0,pointerEvents:"none",backgroundImage:FROST_GRAIN,backgroundSize:"160px 160px",opacity:.08,mixBlendMode:"overlay"}}/>
      <div style={{
        position:"relative",fontSize:isPort?72:64,fontWeight:900,lineHeight:1.12,letterSpacing:1,
        ...gradientText(GOLD_TEXT),filter:"drop-shadow(0 6px 18px rgba(0,0,0,.78))",
      }}>{intro.headline}</div>
      {intro.subline&&<div style={{
        position:"relative",marginTop:8,fontSize:isPort?34:30,fontWeight:900,letterSpacing:1.5,color:"#F6F2EA",
        opacity:subP,transform:`translate3d(0,${(1-subP)*10}px,0)`,textShadow:"0 3px 10px rgba(0,0,0,.8)",
      }}>{intro.subline}</div>}
      <div style={{
        marginTop:12,height:5,borderRadius:99,marginLeft:isPort?"auto":0,marginRight:isPort?"auto":0,
        width:`${Math.round(barP*78)}%`,background:"linear-gradient(90deg,#7EE8C8,#F7E3B5,#E8C27A)",
        boxShadow:"0 0 16px rgba(232,194,122,.65)",
      }}/>
    </div>
  </div>;
};
// 片头引导关注交互动画（磨砂玻璃胶囊 + 虚拟光标滑入点击 + 涟漪粒子绽放 + 按钮丝滑变身「✓ 已关注」）
const FollowCtaWidget:React.FC<{t:number}>=({t})=>{
  const cta=plan.meta.followCta;
  if(!cta||t<cta.from-.05||t>cta.to+.4)return null;
  const inP=enter(t,cta.from,.48,EASE.back);
  const outP=1-interpolate(t,[cta.to-.35,cta.to],[0,1],{...CLAMP,easing:EASE.exit});
  const op=inP*outP;
  if(op<=.001)return null;
  const clickAt=cta.clickAt;
  const clicked=t>=clickAt;
  // 光标滑入 → 按下回弹 → 淡出
  const cursorApproach=enter(t,clickAt-.72,.58,EASE.out);
  const pressP=interpolate(t,[clickAt-.12,clickAt,clickAt+.14],[0,1,0],CLAMP);
  const cursorOut=1-enter(t,clickAt+.32,.36,EASE.out);
  const ripple=enter(t,clickAt,.58,EASE.out);
  const btnScale=1-pressP*.14+(clicked?Math.sin(Math.min(1,(t-clickAt)/.3)*Math.PI)*.09:Math.sin(t*5)*.025);
  const isPort=L.aspect==="9:16";
  return <div style={{
    position:"absolute",left:isPort?68:88,top:isPort?1216:748,width:isPort?780:560,zIndex:36,pointerEvents:"none",
    display:"flex",justifyContent:isPort?"center":"flex-start",
    opacity:op,transform:`translate3d(0,${(1-inP)*28+(1-outP)*18}px,0) scale(${mix(.92,1,inP)})`,
  }}>
    <div style={{
      position:"relative",display:"flex",alignItems:"center",justifyContent:"space-between",gap:18,
      padding:"14px 20px 14px 16px",borderRadius:999,minWidth:isPort?620:480,boxSizing:"border-box",
      background:"linear-gradient(140deg,rgba(24,30,36,.72) 0%,rgba(12,15,18,.84) 100%)",
      backdropFilter:"blur(18px) saturate(150%)",WebkitBackdropFilter:"blur(18px) saturate(150%)",
      border:`1.5px solid ${clicked?"rgba(126,232,200,.68)":"rgba(232,194,122,.56)"}`,
      boxShadow:`0 20px 44px -10px rgba(0,0,0,.72),0 0 32px ${clicked?"rgba(82,208,168,.28)":"rgba(232,194,122,.22)"},inset 0 1.5px 0 rgba(255,252,245,.38)`,
    }}>
      <div style={{display:"flex",alignItems:"center",gap:14}}>
        <div style={{
          width:58,height:58,borderRadius:"50%",display:"grid",placeItems:"center",flexShrink:0,
          background:"linear-gradient(145deg,#F7E3B5,#B8863B)",color:"#1a140d",fontSize:24,fontWeight:900,
          boxShadow:"0 6px 16px rgba(0,0,0,.45),0 0 18px rgba(232,194,122,.45)",
        }}>{cta.name.slice(0,1)}</div>
        <div style={{display:"flex",flexDirection:"column",gap:3}}>
          <div style={{fontSize:26,fontWeight:900,color:"#FFF9EE",lineHeight:1.15}}>{cta.name}</div>
          {cta.sub&&<div style={{fontSize:19,fontWeight:700,color:"rgba(240,234,222,.76)",lineHeight:1.15}}>{cta.sub}</div>}
        </div>
      </div>

      {/* 交互关注按钮 + 点击涟漪 + 虚拟光标 */}
      <div style={{position:"relative",flexShrink:0}}>
        {ripple>0&&ripple<.99&&<div style={{
          position:"absolute",inset:-ripple*26,borderRadius:999,
          border:`3px solid rgba(126,232,200,${(1-ripple)*.85})`,opacity:1-ripple,pointerEvents:"none",
        }}/>}
        <div style={{
          padding:"12px 26px",borderRadius:999,fontSize:24,fontWeight:900,letterSpacing:1,whiteSpace:"nowrap",
          background:clicked?"linear-gradient(135deg,#38B490,#1F7A62)":"linear-gradient(135deg,#F7D78C,#D89B3C)",
          color:clicked?"#F2FFF9":"#1A130A",
          boxShadow:clicked?"0 8px 22px rgba(56,180,144,.45)":"0 8px 22px rgba(232,194,122,.5)",
          transform:`scale(${btnScale.toFixed(4)})`,
        }}>
          {clicked?(cta.doneText||"✓ 已关注"):(cta.buttonText||"+ 关注")}
        </div>
        {/* 极简矢量指针光标 */}
        {cursorApproach>.01&&cursorOut>.01&&<svg width={44} height={44} viewBox="0 0 36 36" style={{
          position:"absolute",right:-6,bottom:-22,pointerEvents:"none",opacity:cursorApproach*cursorOut,
          transform:`translate3d(${mix(48,0,cursorApproach)}px,${mix(42,pressP*6,cursorApproach)}px,0) scale(${1-pressP*.16})`,
          filter:"drop-shadow(0 6px 12px rgba(0,0,0,.7))",
        }}>
          <path d="M6 4 L28 16 L18 19 L14 29 Z" fill="#FFFFFF" stroke="#181410" strokeWidth={2.2} strokeLinejoin="round"/>
        </svg>}
      </div>
    </div>
  </div>;
};
// 顶部短驻章节定位胶囊（大段落切换时出现约 2.8 秒后柔和收起，位于安全区顶部不压人脸与 MG）
const ChapterPill:React.FC<{scene:EditorialScene;t:number}>=({scene,t})=>{
  if(!scene.chapter)return null;
  const showStart=scene.from+.08,showEnd=Math.min(scene.to-.25,showStart+2.85);
  if(t<showStart||t>showEnd+.35)return null;
  const inP=enter(t,showStart,.36,EASE.out);
  const outP=1-interpolate(t,[showEnd,showEnd+.34],[0,1],{...CLAMP,easing:EASE.exit});
  const op=inP*outP;
  if(op<=.001)return null;
  const tone=toneFor(scene);
  const top=L.aspect==="16:9"?74:(scene.pip==="split"?222:204),left=L.aspect==="16:9"?76:(scene.pip==="split"?86:68);
  return <div style={{
    position:"absolute",left,top,zIndex:30,opacity:op,pointerEvents:"none",
    transform:`translate3d(0,${(1-inP)*-14+(1-outP)*-10}px,0)`,
    display:"inline-flex",alignItems:"center",gap:10,padding:"9px 20px",borderRadius:99,
    ...frostedPill(tone.glow,true,14),
    fontSize:L.aspect==="16:9"?22:26,fontWeight:900,letterSpacing:1.2,color:tone.hi,
  }}>
    <span style={{width:8,height:8,borderRadius:"50%",background:tone.hi,boxShadow:`0 0 10px ${tone.a}`}}/>
    {scene.chapter}
  </div>;
};
const clean=(s:string)=>s.replace(/[\p{P}\p{S}]+/gu," ").replace(/\s+/g," ").trim();
const chunk=new RegExp(`.{1,${L.subtitle.maxChars}}`,"gu");
const captions=plan.captions.flatMap(c=>{
  const text=clean(c.text),parts=text.match(chunk)||[];let cursor=c.start;
  return parts.map((part,i)=>{const start=cursor,end=i===parts.length-1?c.end:cursor+(c.end-c.start)*part.length/text.length;cursor=end;return {text:part.trim(),start,end,key:c.key&&part.includes(c.key)?c.key:undefined};});
});
const Caption:React.FC<{t:number;opacity:number}>=({t,opacity})=>{
  const cue=captions.find(c=>t>=c.start&&t<c.end);if(!cue)return null;
  const p=enter(t,cue.start,.16),k=cue.key?cue.text.indexOf(cue.key):-1,sub=plan.meta.subtitle||L.subtitle;
  const fin=plan.meta.captionStyle==="finance";
  return <div data-layout="subtitle" style={{position:"absolute",left:sub.x,top:sub.y,width:sub.width,display:"flex",justifyContent:"center",opacity:p*opacity,transform:`translateY(${(1-p)*8}px)`}}>
    <div style={{position:"relative",fontSize:L.subtitle.font,lineHeight:1.3,whiteSpace:"nowrap",padding:"12px 32px 14px",borderRadius:18,background:fin?"linear-gradient(150deg,rgba(14,19,25,.86),rgba(8,11,15,.92))":"linear-gradient(150deg,rgba(32,27,22,.60),rgba(14,12,10,.70))",backdropFilter:"blur(14px) saturate(145%)",WebkitBackdropFilter:"blur(14px) saturate(145%)",border:fin?"1px solid rgba(126,232,200,.34)":"1px solid rgba(255,248,236,.22)",boxShadow:"0 16px 34px -10px rgba(0,0,0,.68),inset 0 1px 0 rgba(255,252,245,.32)",fontFamily:plan.meta.font?'"Puhui",sans-serif':UI_FONT,fontWeight:800,color:C.ink,textShadow:"0 2px 8px rgba(0,0,0,.68)"}}>
      {fin&&<div style={{position:"absolute",left:26,right:26,top:0,height:1.5,background:"linear-gradient(90deg,transparent,rgba(126,232,200,.72),rgba(247,227,181,.78),transparent)"}}/>}
      {k<0?cue.text:<>{cue.text.slice(0,k)}<span style={{color:C.goldHi,textShadow:"0 0 18px rgba(232,194,122,.52),0 2px 6px rgba(0,0,0,.68)"}}>{cue.key}</span>{cue.text.slice(k+cue.key!.length)}</>}
    </div>
  </div>;
};
const Video:React.FC=()=>{
  useLocalFont(mediaFile(plan.meta.font||"fonts/AlibabaPuHuiTi-Black.woff2"));
  const frame=useCurrentFrame(),{fps}=useVideoConfig(),t=frame/fps;
  const state=samplePresenter(presenterChanges,t,CANVAS);
  const morph=state.active?.morph?state.active:undefined;
  const p=morph?(t-morph.start)/(morph.end-morph.start):0;
  const captionOpacity=plan.meta.editorial==='guided'?1:morph?Math.max(interpolate(p,[0,.16],[1,0],CLAMP),interpolate(p,[.82,1],[0,1],CLAMP)):1;
  const ambient=Math.max(interpolate(state.box[2],[Math.min(dock.circle[2],dock.rect[2]),W],[1,0],CLAMP),1-state.opacity);
  const visibleScenes=scenes.filter(scene=>t>=scene.from-1&&t<contentEnd(scene)+.05);
  // 背景光影随当前镜头色调（冷暖）平滑过渡。
  const glow=toneGlowAt(timing,t);
  return <AbsoluteFill data-review-canvas style={{background:C.bg,fontFamily:'"Puhui","PingFang SC",sans-serif',fontWeight:900,color:C.ink}}>
    <Backdrop t={t} amount={ambient} glow={glow}/>
    {scenes.filter(scene=>!scene.visual&&(scene.kind==="band"||scene.kind==="focus")&&t>=scene.from-1&&t<scene.to+HALF+.05).map(scene=><SceneBackdrop key={scene.from} scene={scene} t={t}/>)}
    {scenes.filter(scene=>scene.visual==='footage'&&t>=scene.from-.24&&t<scene.to+.86).map(scene=>{
      const idx=scenes.indexOf(scene),prev=idx>0?scenes[idx-1]:undefined;
      const chainedIn=!!prev&&prev.visual==='footage'&&Math.abs(prev.to-scene.from)<.12;
      return <GuidedFootage key={scene.from} scene={scene} t={t} chainedIn={chainedIn}/>;
    })}
    {scenes.filter(scene=>scene.visual==='board'&&t>=scene.from-.2&&t<scene.to+.6).map(scene=>{
      const s=st(scene);
      return <CountCtx.Provider key={scene.from} value={s.countDeadline}>
        <GuidedBoard theme={scene.boardTheme} boardLayout={scene.boardLayout} title={scene.title} image={scene.image?mediaFile(scene.image):undefined} box={guidedBoxes(L,scene,plan.meta.faceBox as [number,number,number,number]|undefined)[0]} t={t} from={scene.from} to={scene.to} start={s.start} end={s.end} tone={toneFor(scene)} cues={scene.items.map((item,i)=>({...item,at:s.items[i]}))}/>
      </CountCtx.Provider>;
    })}
    {scenes.filter(scene=>scene.visual==='chart'&&t>=scene.from-.2&&t<scene.to+.6).map(scene=>{
      const s=st(scene);
      return <CountCtx.Provider key={`ch-${scene.from}`} value={s.countDeadline}>
        <GuidedChart chartKind={scene.chartKind} theme={scene.boardTheme} title={scene.title} image={scene.image?mediaFile(scene.image):undefined} box={guidedBoxes(L,scene,plan.meta.faceBox as [number,number,number,number]|undefined)[0]} t={t} from={scene.from} to={scene.to} start={s.start} end={s.end} tone={toneFor(scene)} cues={scene.items.map((item,i)=>({...item,at:s.items[i]}))}/>
      </CountCtx.Provider>;
    })}
    {scenes.filter(scene=>scene.visual==='card-stream'&&t>=scene.from-.2&&t<scene.to+.6).map(scene=>{
      const s=st(scene);
      const streamSlides=(s.slides.length?s.slides:scene.items.map((it,i)=>({...it,at:s.items[i]}))).map(sl=>({
        text:sl.text||"",at:sl.at,glyph:(sl as Item).glyph,label:sl.label,sourceText:sl.sourceText,
        image:sl.image,video:sl.video,videoStart:sl.videoStart,crop:sl.crop,countDeadline:(sl as Slide).countDeadline??s.countDeadline,
      }));
      return <GuidedCardStream key={`cs-${scene.from}`} title={scene.title} box={guidedBoxes(L,scene,plan.meta.faceBox as [number,number,number,number]|undefined)[0]} t={t} from={scene.from} to={scene.to} start={s.start} end={s.end} tone={toneFor(scene)} slideTones={tonesOf(scene)} slides={streamSlides} aspect={L.aspect} background={plan.background} Media={Media} mediaFile={mediaFile}/>;
    })}
    {visibleScenes.filter(scene=>!scene.overlay).map(scene=><SceneContent key={scene.from} scene={scene} t={t}/>)}
    <Foreground t={t} W={W} H={H} amount={ambient} glow={glow}/>
    <Presenter t={t}/>
    {visibleScenes.filter(scene=>scene.overlay).map(scene=><SceneContent key={scene.from} scene={scene} t={t}/>)}
    <IntroHero t={t}/>
    <FollowCtaWidget t={t}/>
    {scenes.filter(scene=>scene.chapter&&t>=scene.from&&t<=scene.to+.5).map(scene=><ChapterPill key={`ch-${scene.from}`} scene={scene} t={t}/>)}
    <Caption t={t} opacity={captionOpacity}/>
  </AbsoluteFill>;
};
const SafeVideo:React.FC=()=>{const face=plan.meta.faceBox||L.faceBox;return <AbsoluteFill><Video/>
  {L.platform.map(([x,y,w,h],i)=><div key={i} style={{position:"absolute",left:x,top:y,width:w,height:h,background:"#ed756444"}}/>)}
  <div style={{position:"absolute",left:L.safe[0],top:L.safe[1],width:L.safe[2],height:L.safe[3],border:"2px dashed #8ee0b4"}}/>
  <div style={{position:"absolute",left:face[0],top:face[1],width:face[2],height:face[3],border:"2px dashed #f2c14e"}}/>
</AbsoluteFill>;};

return {Video,SafeVideo};
}
