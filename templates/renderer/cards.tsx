import React from "react";
import {interpolate} from "remotion";
import {C,CLAMP,DUR,EASE,FROST_GRAIN,INK_TEXT,R,SMOOTH,carouselIndex,enter,mix,rgba,toneOf,toneSurface} from "./design";
import type {Tone} from "./design";
import {MgDef,numberOf} from "./semantics";
import {Badge,CountCtx} from "./ornaments";
import {Mark,ToneCtx,VizArt} from "./mg";
import {QUOTE,carouselPose} from "./rules.mjs";
import type {CardLayout,Geom,Part,SlideLayout} from "./rules.mjs";

// 大卡片：版式（每块文字/图形/标签的位置与字号）全部来自 rules.mjs，规划检查用同一份版式核对比例、溢出与碰撞。
export type Slide={countDeadline?:number;text?:string;image?:string;video?:string;videoStart?:number;crop?:string;at:number;sourceText?:string;label?:string};
export {carouselIndex};
export type MediaFn=React.FC<{image?:string;video?:string;from:number;videoStart?:number;t:number;crop?:string;scale?:number;dy?:number}>;
type WordsFn=React.FC<{text:string;t:number;at:number;fill?:string}>;
const part=(parts:Part[],id:string)=>parts.find(p=>p.id===id);
const abs=(b:number[]):React.CSSProperties=>({position:"absolute",left:b[0],top:b[1],width:b[2],height:b[3]});

const Sweep:React.FC<{t:number;at:number;radius?:number;tone:Tone}>=({t,at,radius=R.card,tone})=>{
  const p=interpolate(t,[at,at+DUR.glint],[0,1],{...CLAMP,easing:EASE.move});
  if(p<=0||p>=1)return null;
  return <div style={{position:"absolute",inset:0,borderRadius:radius,overflow:"hidden",pointerEvents:"none",mixBlendMode:"screen"}}>
    <div style={{position:"absolute",top:-40,bottom:-40,width:"46%",left:`${mix(-60,130,p)}%`,transform:"skewX(-18deg)",background:`linear-gradient(90deg,transparent,${rgba(tone.glow.map(v=>Math.round(v+(255-v)*.6)),.34)} 50%,transparent)`}}/>
  </div>;
};

// 大卡片壳：真·磨砂玻璃质感（半透明润色渐变 + 单层硬件 backdropFilter 模糊 + 斜向玻璃反光 + 细蚀刻磨砂颗粒 + 顶部光棱）；扫光只上大卡片。
export const GlassShell:React.FC<{w:number;h:number;t:number;at:number;tone:Tone;strong?:boolean;radius?:number;style?:React.CSSProperties;glint?:boolean;children?:React.ReactNode}>=({w,h,t,at,tone,strong,radius=R.card,style,glint=true,children})=>{
  const p=enter(t,at,.6,EASE.out),o=enter(t,at,.32);
  return <ToneCtx.Provider value={tone}><div style={{position:"relative",width:w,height:h,borderRadius:radius,overflow:"hidden",...toneSurface(tone,strong),opacity:o,transform:`translate3d(0,${(1-p)*36}px,0) scale(${mix(.94,1,p)})`,...style}}>
    <div style={{position:"absolute",inset:0,pointerEvents:"none",background:`linear-gradient(128deg,rgba(255,255,255,.16) 0%,rgba(255,255,255,.04) 30%,transparent 52%,rgba(255,255,255,.03) 100%)`}}/>
    <div style={{position:"absolute",inset:0,pointerEvents:"none",backgroundImage:FROST_GRAIN,backgroundSize:"180px 180px",opacity:.09,mixBlendMode:"overlay"}}/>
    <div style={{position:"absolute",left:24,right:24,top:0,height:1.5,pointerEvents:"none",background:`linear-gradient(90deg,transparent,${rgba(tone.glow,.68)} 32%,rgba(255,255,255,.78) 50%,${rgba(tone.glow,.58)} 68%,transparent)`}}/>
    {children}
    {glint&&<Sweep t={t} at={at+.45} radius={radius} tone={tone}/>}
  </div></ToneCtx.Provider>;
};

// 实景井：统一提亮（暗素材自动抬亮度），不加暖黄滤镜；dim 用于非焦点卡。
const PhotoWell:React.FC<{Media:MediaFn;slide:Slide;from:number;t:number;at:number;style?:React.CSSProperties;dim?:number}>=({Media,slide,from,t,at,style,dim=0})=>
  <div style={{position:"absolute",overflow:"hidden",...style}}>
    <div style={{position:"absolute",inset:-24,filter:`saturate(${mix(1,.8,dim)}) brightness(${mix(1.1,.82,dim)}) contrast(1.04)`}}>
      <Media image={slide.image} video={slide.video} videoStart={slide.videoStart} from={from} t={t} crop={slide.crop} scale={1.12-enter(t,at,6,EASE.move)*.08} dy={(1-enter(t,at,.7))*-20}/>
    </div>
  </div>;

const VizMod:React.FC<{def?:MgDef;t:number;at:number;box?:number[];text?:string}>=({def,t,at,box,text})=>{
  if(!def||!box)return null;
  const n=text?numberOf(text):undefined,minutes=text?.match(/(\d+)\s*分钟/),ratio=n?.ratio??(minutes?Math.min(1,Number(minutes[1])/60):undefined);
  const p=enter(t,at,.55,EASE.out);
  return <div style={{...abs(box),opacity:p,transform:`scale(${mix(.86,1,p)})`}}>
    <VizArt kind={def.viz} t={t} at={at} w={box[2]} h={box[3]} opts={def.opts} ratio={ratio} glyph={def.glyph}/>
  </div>;
};
const TextPart:React.FC<{p?:Part;t:number;at:number;text?:string;fill?:string;Words:WordsFn;style?:React.CSSProperties;children?:React.ReactNode}>=({p,t,at,text,fill,Words,style,children})=>
  p&&text?<div style={{position:"absolute",left:p.box[0],top:p.box[1],fontSize:p.size,lineHeight:1.15,whiteSpace:"nowrap",letterSpacing:p.role==="big"?-2:0,filter:"drop-shadow(0 10px 22px rgba(0,0,0,.5))",...style}}>
    <Words text={text} t={t} at={at} fill={fill}/>{children}
  </div>:null;

// 数据大卡：实景区 + 原文关键词放大（大字=卡高18–25%，次级=8–12%），MG 图形占独立区，互不压字。
export const DataHero:React.FC<{
  L:Geom;layout:CardLayout;tone:Tone;t:number;at:number;from:number;Media:MediaFn;
  media:Slide;items:{text:string;at:number}[];def?:MgDef;Words:WordsFn;
}>=({L,layout,tone,t,at,from,Media,media,items,def,Words})=>{
  const [x,y,w,h]=L.hero,photo=part(layout.parts,"photo")!;
  return <div data-layout="data-hero" style={{position:"absolute",left:x,top:y}}>
    <GlassShell w={w} h={h} t={t} at={at} tone={tone} strong>
      <PhotoWell Media={Media} slide={media} from={from} t={t} at={at} style={{...abs(photo.box),borderRadius:20}}/>
      {items.map((item,i)=>{
        const p=part(layout.parts,"item"+i),main=i===items.length-1,dim=items[i+1]?enter(t,items[i+1].at,DUR.focus,EASE.move):0;
        if(t<item.at)return null;
        return <TextPart key={i} p={p} t={t} at={item.at} text={item.text} fill={main?tone.text:INK_TEXT} Words={Words} style={{opacity:mix(1,.55,dim)}}/>;
      })}
      <VizMod def={def} t={t} at={at+.35} box={part(layout.parts,"viz")?.box} text={items.at(-1)?.text}/>
    </GlassShell>
  </div>;
};

// 对照大卡：一张卡里上下（竖屏）/左右（横屏）两块实景；以前=冰蓝冷调划掉，现在=黑金点亮。
export const CompareHero:React.FC<{
  L:Geom;layout:CardLayout;t:number;aAt:number;bAt:number;from:number;Media:MediaFn;
  a:Slide;b?:Slide;Words:WordsFn;
}>=({L,layout,t,aAt,bAt,from,Media,a,b,Words})=>{
  const [x,y,w,h]=L.hero,ice=toneOf("ice"),gold=toneOf("gold");
  const strike=enter(t,bAt+.18,.42,EASE.move),dim=enter(t,bAt,DUR.focus,EASE.move);
  const Face:React.FC<{slide:Slide;i:number;at:number;now:boolean}>=({slide,i,at,now})=>{
    const face=part(layout.parts,"face"+i)!,[fx,fy]=face.box,chip=part(layout.parts,"chip"+i),mark=part(layout.parts,"mark"+i),text=part(layout.parts,"item"+i);
    const tone=now?gold:ice,rel=(b:number[])=>[b[0]-fx,b[1]-fy,b[2],b[3]];
    return <ToneCtx.Provider value={tone}><div style={{...abs(face.box),borderRadius:22,overflow:"hidden",opacity:enter(t,at,.3),boxShadow:`0 0 0 1px ${rgba(tone.glow,now?.0:.0)},0 18px 40px -14px rgba(0,0,0,.6)`}}>
      <PhotoWell Media={Media} slide={slide} from={from} t={t} at={at} dim={now?0:dim*.7} style={{inset:0}}/>
      <div style={{position:"absolute",inset:0,background:now?`linear-gradient(180deg,rgba(14,11,8,.1),rgba(14,11,8,.12) 40%,rgba(14,11,8,.8))`:`linear-gradient(180deg,${rgba([16,26,40],.25)},${rgba([10,16,26],.78)})`}}/>
      {chip&&<div style={{...abs(rel(chip.box)),borderRadius:999,display:"grid",placeItems:"center",background:rgba(tone.glow,.2),color:tone.hi,fontSize:chip.size,fontWeight:700,lineHeight:1}}>{slide.label||chip.text}</div>}
      {mark&&<div style={abs(rel(mark.box))}><Mark t={t} at={at+(now?.55:.2)} ok={now} size={mark.box[2]}/></div>}
      {text&&<div style={{position:"absolute",left:text.box[0]-fx,top:text.box[1]-fy,fontSize:text.size,lineHeight:1.15,whiteSpace:"nowrap",filter:"drop-shadow(0 10px 22px rgba(0,0,0,.5))"}}>
        <div style={{position:"relative",display:"inline-block"}}>
          <Words text={slide.text||""} t={t} at={at+.08} fill={now?gold.text:INK_TEXT}/>
          {!now&&<div style={{position:"absolute",left:-4,right:-4,top:"54%",height:Math.max(4,Math.round(text.size!*.07)),borderRadius:5,background:C.wine,transformOrigin:"0 50%",transform:`scaleX(${strike})`}}/>}
        </div>
      </div>}
    </div></ToneCtx.Provider>;
  };
  return <div data-layout="compare-hero" style={{position:"absolute",left:x,top:y}}>
    <GlassShell w={w} h={h} t={t} at={aAt} tone={b&&t>=bAt?gold:ice}>
      {t>=aAt&&<Face slide={a} i={0} at={aAt} now={false}/>}
      {b&&t<bAt+.3&&(()=>{const f=part(layout.parts,"face1");if(!f)return null;const fade=1-enter(t,bAt,.3);
        // 后半卡预告：B 的实景先以虚化暗影占位，避免出现大面积纯色空卡，B 出现时清晰化接替
        return <div style={{...abs(f.box),borderRadius:22,overflow:"hidden",opacity:.42*enter(t,aAt+.25,.5)*fade}}>
          <div style={{position:"absolute",inset:-24,filter:"blur(10px) saturate(.7)"}}><PhotoWell Media={Media} slide={b} from={from} t={t} at={aAt} style={{inset:24}}/></div>
        </div>;})()}
      {b&&t>=bAt&&<Face slide={b} i={1} at={bAt} now/>}
    </GlassShell>
  </div>;
};

// 实景重点大卡：视频/图片铺满卡片，底部关键词（卡高18–25%），信息图形在关键词上方右侧。
export const MediaHero:React.FC<{
  L:Geom;layout:CardLayout;tone:Tone;t:number;at:number;from:number;Media:MediaFn;
  media:Slide;text?:string;textAt?:number;def?:MgDef;Words:WordsFn;
}>=({L,layout,tone,t,at,from,Media,media,text,textAt=at,def,Words})=>{
  const [x,y,w,h]=L.hero,zoom=enter(t,textAt,.7,EASE.out),tp=part(layout.parts,"text");
  const p=tp;
  return <div data-layout="media-hero" style={{position:"absolute",left:x,top:y}}>
    <GlassShell w={w} h={h} t={t} at={at} tone={tone}>
      <PhotoWell Media={Media} slide={media} from={from} t={t} at={at} style={{inset:0}}/>
      <div style={{position:"absolute",inset:0,background:L.aspect==="16:9"?"linear-gradient(90deg,rgba(12,10,8,.5),rgba(12,10,8,.04) 50%,rgba(12,10,8,.3)),linear-gradient(180deg,rgba(12,10,8,.16),transparent 30%,rgba(12,10,8,.74))":"linear-gradient(180deg,rgba(12,10,8,.16),transparent 36%,rgba(12,10,8,.78))"}}/>
      {t>=textAt&&<TextPart p={p} t={t} at={textAt} text={text} fill={tone.text} Words={Words} style={{transform:`scale(${mix(1.08,1,zoom)})`,transformOrigin:"0 60%"}}/>}
      <VizMod def={def} t={t} at={textAt+.3} box={part(layout.parts,"viz")?.box} text={text}/>
    </GlassShell>
  </div>;
};

const SlideFace:React.FC<{slide:Slide;lay:SlideLayout;tone:Tone;t:number;at:number;from:number;Media:MediaFn;i:number;active:boolean;Words:WordsFn;def?:MgDef}>=({slide,lay,tone,t,at,from,Media,i,active,Words,def})=>{
  const badge=part(lay.parts,"badge")!;
  return <ToneCtx.Provider value={tone}>
    <PhotoWell Media={Media} slide={slide} from={from} t={t} at={at} dim={active?0:.35} style={{inset:0}}/>
    <div style={{position:"absolute",inset:0,background:"linear-gradient(180deg,rgba(14,11,8,.1),transparent 34%,rgba(14,11,8,.82))"}}/>
    <div style={{position:"absolute",left:badge.box[0],top:badge.box[1]}}><Badge n={i+1} t={t} at={at} size={badge.box[2]} tone={tone}/></div>
    <CountCtx.Provider value={slide.countDeadline??Infinity}><TextPart p={part(lay.parts,"text")} t={t} at={at+.08} text={slide.text} fill={active?tone.text:INK_TEXT} Words={Words}/></CountCtx.Provider>
    {active&&<VizMod def={def} t={t} at={at+.25} box={part(lay.parts,"viz")?.box} text={slide.text}/>}
  </ToneCtx.Provider>;
};

// 图片卡片轮播（≤5 张）：透视、近大远小、远处虚化，焦点卡居中；相邻两张推移全程投影间距≥24px（rules.mjs 计算步距），
// 侧卡保持足够亮度与尺寸；主体框外裁切并做边缘渐隐，不压标题与字幕。
export const ImageCarousel:React.FC<{
  L:Geom;layouts:SlideLayout[];tones:Tone[];t:number;from:number;Media:MediaFn;slides:Slide[];
  Words:WordsFn;defFor?:(s:Slide)=>MgDef|undefined;
}>=({L,layouts,tones,t,from,Media,slides,Words,defFor})=>{
  const c=L.carousel,[x,y,w,h]=c.stage,{w:cw,h:ch}=c;
  const ats=slides.map(s=>s.at),k=carouselIndex(ats,t,DUR.carousel),cx=c.cx-x,cy=h/2;
  const vis=slides.map((d,i)=>({d,i,pos:i-k})).filter(v=>Math.abs(v.pos)<1.95).sort((a,b)=>Math.abs(b.pos)-Math.abs(a.pos));
  const enterAt=slides[0]?.at??from,fade=`linear-gradient(90deg,transparent 0,#000 ${c.fade[0]}px,#000 calc(100% - ${c.fade[1]}px),transparent 100%)`;
  return <div data-layout="carousel" style={{position:"absolute",left:x,top:y,width:w,height:h,overflow:"hidden",WebkitMaskImage:fade,maskImage:fade,perspective:c.persp,perspectiveOrigin:`${cx}px 50%`}}>
    {vis.map(({d,i,pos})=>{
      const p=carouselPose(c,pos,c.step),a=Math.abs(pos),o=enter(t,enterAt,.4)*p.opacity;
      return <div key={i} style={{position:"absolute",left:cx-cw/2,top:cy-ch/2,width:cw,height:ch,zIndex:p.z,opacity:o,
        transform:`translateX(${p.dx}px) rotateY(${p.rot}deg) scale(${p.sc})`,
        filter:`brightness(${p.bright}) saturate(${1-.1*Math.min(a,1)}) blur(${p.blur}px)`,
        borderRadius:R.card,overflow:"hidden",...toneSurface(tones[i]||toneOf(),a<.5)}}>
        <SlideFace slide={d} lay={layouts[i]} tone={tones[i]||toneOf()} t={t} at={d.at} from={from} Media={Media} i={i} active={a<.35} Words={Words} def={defFor?.(d)}/>
        {a<.2&&<Sweep t={t} at={d.at+.4} tone={tones[i]||toneOf()}/>}
      </div>;
    })}
  </div>;
};

// 纵深推进：一张大卡固定在原位，镜头「穿过」当前实景推向下一张——旧画面放大虚化淡出、新画面由远及近变清晰，
// 卡壳只做 3% 呼吸，不会出现两张卡叠在一起；文字与编号随当前张替换。
export const DepthTunnel:React.FC<{
  L:Geom;layouts:SlideLayout[];tones:Tone[];card:number[];t:number;from:number;Media:MediaFn;slides:Slide[];
  Words:WordsFn;defFor?:(s:Slide)=>MgDef|undefined;
}>=({L,layouts,tones,card,t,from,Media,slides,Words,defFor})=>{
  const [x,y]=L.hero,[ox,oy,cw,ch]=card;
  const ats=slides.map(s=>s.at),k=carouselIndex(ats,t,DUR.tunnel),enterAt=slides[0]?.at??from,cur=Math.min(slides.length-1,Math.round(k)),frac=k-Math.floor(k);
  const tone=tones[cur]||toneOf(),lay=layouts[cur],d=slides[cur],badge=part(lay.parts,"badge")!;
  const pulse=1-.03*Math.sin(Math.PI*frac),textOp=1-SMOOTH(Math.abs(k-cur)/.5);
  return <div data-layout="tunnel" style={{position:"absolute",left:x+ox,top:y+oy}}>
    <GlassShell w={cw} h={ch} t={t} at={enterAt} tone={tone} strong style={{scale:String(pulse)}}>
      {slides.map((sl,i)=>{
        const pos=i-k;if(pos<=-1||pos>=1)return null;
        let sc=1,op=1,blur=0;
        if(pos<0){const u=-pos;sc=1+.3*SMOOTH(u);op=1-SMOOTH(u/.75);blur=u*7;}
        else if(pos>0){const v=SMOOTH(1-pos);sc=mix(.86,1,v);op=SMOOTH((1-pos-.25)/.75);blur=(1-v)*8;}
        if(op<=.001)return null;
        return <div key={i} style={{position:"absolute",inset:0,opacity:op,transform:`scale(${sc})`,filter:blur>.05?`blur(${blur}px)`:undefined}}>
          <PhotoWell Media={Media} slide={sl} from={from} t={t} at={sl.at} style={{inset:0}}/>
        </div>;
      })}
      <div style={{position:"absolute",inset:0,background:"linear-gradient(180deg,rgba(14,11,8,.1),transparent 34%,rgba(14,11,8,.82))"}}/>
      <div style={{position:"absolute",left:badge.box[0],top:badge.box[1],opacity:textOp}}><Badge n={cur+1} t={t} at={d.at} size={badge.box[2]} tone={tone}/></div>
      <div style={{opacity:textOp}}><CountCtx.Provider value={d.countDeadline??Infinity}><TextPart p={part(lay.parts,"text")} t={t} at={d.at+.08} text={d.text} fill={tone.text} Words={Words}/></CountCtx.Provider></div>
      <div style={{opacity:textOp}}><VizMod def={defFor?.(d)} t={t} at={d.at+.25} box={part(lay.parts,"viz")?.box} text={d.text}/></div>
    </GlassShell>
  </div>;
};

// 金句卡（真人包装落在 overlay 区，不压脸）：字号=卡高18–25%，放不下自动换成上下两行。
export const QuoteBar:React.FC<{
  layout:CardLayout;tone:Tone;t:number;start?:number;items:{text:string;at:number;ok?:boolean}[];Words:WordsFn;
}>=({layout,tone,t,start,items,Words})=>{
  const [x,y,w,h]=layout.box,at=start??items[0]?.at??0;
  return <div data-layout="quote-bar" style={{position:"absolute",left:x,top:y}}>
    <GlassShell w={w} h={h} t={t} at={at} tone={tone} strong>
      {items.map((item,i)=>{
        if(t<item.at)return null;
        const mark=part(layout.parts,"mark"+i),lift={opacity:enter(t,item.at,.3),transform:`translateY(${(1-enter(t,item.at,.55,EASE.back))*20}px)`};
        return <React.Fragment key={i}>
          {mark&&item.ok!==undefined&&<div style={{...abs(mark.box),...lift}}><Mark t={t} at={item.at+QUOTE.markDelay} ok={item.ok} size={mark.box[2]}/></div>}
          <TextPart p={part(layout.parts,"item"+i)} t={t} at={item.at} text={item.text} fill={item.ok===false?INK_TEXT:tone.text} Words={Words} style={lift}/>
        </React.Fragment>;
      })}
    </GlassShell>
  </div>;
};
