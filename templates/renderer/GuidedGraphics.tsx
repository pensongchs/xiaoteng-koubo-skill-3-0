import React from "react";
import {AbsoluteFill,Img,interpolate} from "remotion";
import {C,CLAMP,DUR,EASE,FROST_GRAIN,GOLD_TEXT,INK_TEXT,SMOOTH,carouselIndex,enter,frostedPill,mix,rgba} from "./design";
import {GlyphIcon,Mark,ToneCtx,VizArt} from "./mg";
import {CountCtx,CountText} from "./ornaments";
import {negative,numberOf,textWidth} from "./rules.mjs";
import type {Box,Tone} from "./rules.mjs";
import type {Glyph,Viz} from "./semantics";

export type GuidedVisual="flow"|"merge"|"parallel"|"note"|"device"|"footage"|"kinetic"|"callout"|"stat"|"stamp"|"ledger"|"board"|"tags"|"ticker"|"combo"|"card-stream"|"chart";
export type GuidedAnchor="left"|"right"|"split"|"shoulder-left"|"shoulder-right"|"board"|"top";
export type BoardTheme="gold"|"paper";
export type BoardLayout="steps"|"compare"|"funnel";
export type ChartKind="trend"|"bars"|"cycle";
export type FootageCamera="push"|"pull"|"track";

type Cue={text:string;at:number;glyph?:Glyph;label?:string;sourceText?:string;image?:string;video?:string;videoStart?:number;crop?:string;countDeadline?:number};
type MediaFn=React.FC<{image?:string;video?:string;from:number;videoStart?:number;t:number;crop?:string;scale?:number;dy?:number}>;
type Props={
  visual:GuidedVisual;
  anchor?:GuidedAnchor;
  boardTheme?:BoardTheme;
  boardLayout?:BoardLayout;
  title?:string;
  image?:string;
  boxes:Box[];
  t:number;
  start:number;
  end:number;
  tone:Tone;
  cues:Cue[];
};

const fit=(text:string,max:number,width:number)=>Math.max(20,Math.min(max,Math.floor(width/Math.max(textWidth(text,1),1))));
const gradText=(fill:string):React.CSSProperties=>({backgroundImage:fill,WebkitBackgroundClip:"text",backgroundClip:"text",color:"transparent",WebkitTextFillColor:"transparent"});

const GLYPH_VIZ:Partial<Record<Glyph,Viz>>={
  doc:"checklist",
  bank:"donut",
  receipt:"bars",
  stamp:"stamp",
  search:"radius",
  building:"floors",
  house:"plan",
  clock:"hourglass",
  calendar:"calendar",
  up:"area",
  down:"area",
  car:"distance",
  pin:"radius",
  stairs:"steps",
  family:"split",
  star:"stars",
};

const SweepBeam:React.FC<{t:number;at:number;tone:Tone;radius?:number}>=({t,at,tone,radius=24})=>{
  const p=interpolate(t,[at,at+DUR.glint*1.05],[0,1],{...CLAMP,easing:EASE.move});
  if(p<=0||p>=1)return null;
  const hi=tone.glow.map(v=>Math.round(v+(255-v)*.68));
  return <div style={{position:"absolute",inset:0,borderRadius:radius,overflow:"hidden",pointerEvents:"none",mixBlendMode:"screen"}}>
    <div style={{position:"absolute",top:-50,bottom:-50,width:"42%",left:`${mix(-58,132,p)}%`,transform:"skewX(-20deg)",background:`linear-gradient(90deg,transparent,${rgba(hi,.32)} 48%,${rgba([255,255,255],.18)} 52%,transparent)`}}/>
  </div>;
};

const SmartText:React.FC<{text:string;t:number;at:number;fill:string;style?:React.CSSProperties}>=({text,t,at,fill,style})=>{
  const n=numberOf(text);
  if(n&&!(n as {chinese?:boolean}).chinese){
    return <span style={{display:"inline-block",whiteSpace:"nowrap",...style}}><CountText text={text} t={t} at={at} fill={fill}/></span>;
  }
  return <span style={{display:"inline-block",whiteSpace:"nowrap",...gradText(fill),...style}}>{text}</span>;
};

const IconBadge:React.FC<{glyph?:Glyph;size:number;color:string;glow:readonly number[];active?:boolean;t:number;light?:boolean}>=({glyph,size,color,glow,active=true,t,light=false})=>{
  const pulse=active?1+Math.sin(t*3.2)*.035:1;
  const box=Math.round(size*1.65);
  return <div style={{
    width:box,height:box,borderRadius:Math.round(box*.3),display:"grid",placeItems:"center",flexShrink:0,position:"relative",
    background:light
      ?`linear-gradient(145deg,${rgba(glow,active?.26:.14)},rgba(255,252,246,.88))`
      :`linear-gradient(145deg,${rgba(glow,active?.36:.18)},rgba(28,24,20,.64) 68%,rgba(14,12,10,.76))`,
    boxShadow:light
      ?`0 10px 22px -8px rgba(40,30,16,.18),inset 0 1px 0 rgba(255,255,255,.92)`
      :active
        ?`0 10px 24px -8px rgba(0,0,0,.58),0 0 22px ${rgba(glow,.32)},inset 0 1px 0 rgba(255,252,245,.42)`
        :`0 6px 14px -6px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.18)`,
    border:`1px solid ${rgba(glow,active?.54:.24)}`,
    transform:`scale(${pulse})`,
  }}>
    {glyph
      ?<GlyphIcon name={glyph} size={size} color={color} style={{filter:light?undefined:`drop-shadow(0 0 8px ${rgba(glow,.55)})`}}/>
      :<div style={{width:size*.42,height:size*.42,borderRadius:"50%",background:color,boxShadow:`0 0 12px ${color}`}}/>}
  </div>;
};

// 真·磨砂玻璃主外壳：半透明润色渐变 + 单层硬件 backdropFilter 模糊折射 + 斜向玻璃反光层 + 细磨砂蚀刻微颗粒 + 顶部棱光
const CardShell:React.FC<{
  tone:Tone;t:number;start:number;radius?:number;footage?:boolean;autoHeight?:boolean;padding?:string;style?:React.CSSProperties;children:React.ReactNode;
}>=({tone,t,start,radius=24,footage=false,autoHeight=false,padding="24px 26px",style,children})=>{
  const glow=tone.glow;
  const breath=.86+.14*Math.sin((t-start)*1.7);
  return <div style={{
    position:"relative",width:"100%",height:autoHeight?"auto":"100%",borderRadius:radius,boxSizing:"border-box",padding,overflow:"hidden",
    background:footage
      ?`linear-gradient(142deg,rgba(36,31,26,.58) 0%,rgba(18,16,14,.52) 54%,rgba(10,9,8,.68) 100%)`
      :`linear-gradient(142deg,${tone.card[0]} 0%,${tone.card[1]} 52%,${tone.card[2]} 100%)`,
    backdropFilter:"blur(18px) saturate(148%)",
    WebkitBackdropFilter:"blur(18px) saturate(148%)",
    border:`1px solid ${rgba(glow,footage?.34:.42)}`,
    boxShadow:`0 28px 58px -16px rgba(0,0,0,.64),0 10px 24px -8px rgba(0,0,0,.38),0 0 38px ${rgba(glow,footage?.16:.20)},inset 0 1.5px 0 rgba(255,252,245,.42),inset 1px 0 0 rgba(255,250,242,.18),inset 0 -1px 0 rgba(0,0,0,.32)`,
    ...style,
  }}>
    {/* 斜向通透玻璃高光反射面 */}
    <div style={{position:"absolute",inset:0,pointerEvents:"none",background:"linear-gradient(128deg,rgba(255,255,255,.17) 0%,rgba(255,255,255,.04) 30%,transparent 54%,rgba(255,255,255,.035) 100%)"}}/>
    {/* 细蚀刻磨砂颗粒纹理 */}
    <div style={{position:"absolute",inset:0,pointerEvents:"none",backgroundImage:FROST_GRAIN,backgroundSize:"180px 180px",opacity:.09,mixBlendMode:"overlay"}}/>
    {/* 角落微呼吸玻璃内光晕 */}
    <div style={{position:"absolute",left:-60,top:-70,width:280,height:240,borderRadius:"50%",background:`radial-gradient(circle,${rgba(glow,.24*breath)},transparent 70%)`,pointerEvents:"none"}}/>
    <div style={{position:"absolute",right:-70,bottom:-80,width:260,height:220,borderRadius:"50%",background:`radial-gradient(circle,${rgba(glow,.15*breath)},transparent 72%)`,pointerEvents:"none"}}/>
    {/* 顶部冰晶光棱 */}
    <div style={{position:"absolute",left:24,right:24,top:0,height:1.5,background:`linear-gradient(90deg,transparent,${rgba(glow,.72)} 30%,rgba(255,255,255,.82) 50%,${rgba(glow,.58)} 70%,transparent)`,pointerEvents:"none"}}/>
    <div style={{position:"relative",zIndex:1,width:"100%",height:autoHeight?"auto":"100%"}}>
      {children}
    </div>
    <SweepBeam t={t} at={start+.32} tone={tone} radius={radius}/>
  </div>;
};

const CardHeader:React.FC<{title?:string;tone:Tone;t:number;start:number;maxWidth:number;compact?:boolean}>=({title,tone,t,start,maxWidth,compact=false})=>{
  if(!title)return null;
  const p=enter(t,start+.05,.46,EASE.out);
  const dotPulse=.7+.3*Math.sin((t-start)*4);
  const size=fit(title,compact?27:31,maxWidth-48);
  return <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:compact?12:18,opacity:p,transform:`translate3d(0,${(1-p)*10}px,0)`}}>
    <div style={{width:10,height:10,borderRadius:"50%",background:tone.hi,boxShadow:`0 0 ${10+6*dotPulse}px ${tone.a}`,flexShrink:0}}/>
    <div style={{width:Math.max(18,28*p),height:3,borderRadius:99,background:`linear-gradient(90deg,${tone.hi},${rgba(tone.glow,.25)})`,flexShrink:0}}/>
    <div style={{fontSize:size,fontWeight:900,letterSpacing:1.2,lineHeight:1.15,...gradText(tone.text),filter:"drop-shadow(0 4px 12px rgba(0,0,0,.52))"}}>{title}</div>
  </div>;
};

// =========================================================================
// B-ROLL 体系 A：GuidedCardStream（场景化图片/视频 3D 磨砂玻璃卡片流）
// 适用于：文案讲到具体场景列举、多细节观察、案例串联时，用真实/生成实景卡片流生动承接每句台词
// =========================================================================
export const GuidedCardStream:React.FC<{
  title?:string;box:Box;t:number;from:number;to:number;start:number;end:number;
  tone:Tone;slideTones:Tone[];slides:Cue[];aspect:"9:16"|"16:9";background?:string;Media:MediaFn;mediaFile:(f:string)=>string;
}>=({title,box:[bx,by,bw,bh],t,from,to,start,tone,slideTones,slides,aspect,background,Media,mediaFile})=>{
  const inP=SMOOTH((t-from+.18)/.44);
  const outP=1-SMOOTH((t-to+.06)/.54);
  const vis=inP*outP;
  if(vis<=.001||!slides.length)return null;

  const clipPct=Math.round(mix(100,0,inP));
  const ats=slides.map(s=>s.at);
  const k=carouselIndex(ats,t,DUR.carousel);
  const activeIdx=Math.min(slides.length-1,Math.max(0,Math.round(k)));
  const activeSlide=slides[activeIdx]||slides[0];
  const activeTone=slideTones[activeIdx]||tone;
  const bgImg=activeSlide.image||background;
  const land=aspect==="16:9";
  const headH=title?96:18;
  const dotsH=34;
  const stageH=bh-headH-dotsH;
  const cardW=land?Math.min(520,Math.round(bw*.37)):Math.min(680,Math.round(bw*.86));
  const cardH=Math.min(stageH-28,land?520:620);
  const stepX=Math.round(cardW*(land?.96:.88));
  const cx=bw/2,cy=stageH/2;
  const headP=enter(t,start+.04,.44,EASE.out);
  const flashP=interpolate(t,[from-.1,from+.38],[0,1],{...CLAMP,easing:EASE.move});
  const flashOp=Math.sin(flashP*Math.PI)*.34;
  const edgeFade="linear-gradient(90deg,transparent 0,#000 36px,#000 calc(100% - 36px),transparent 100%)";

  const visible=slides.map((sl,i)=>({sl,i,pos:i-k})).filter(v=>Math.abs(v.pos)<2.05).sort((a,b)=>Math.abs(b.pos)-Math.abs(a.pos));

  return <ToneCtx.Provider value={activeTone}><AbsoluteFill style={{
    opacity:vis,overflow:"hidden",background:C.bg,
    clipPath:inP<.99?`polygon(0 0, ${100-clipPct}% 0, ${Math.max(0,108-clipPct)}% 100%, 0 100%)`:undefined,
  }}>
    {/* 同源实景柔焦氛围底：让磨砂玻璃卡片流拥有通透层次 */}
    {bgImg&&<AbsoluteFill style={{overflow:"hidden",transform:`scale(${mix(1.16,1.24,SMOOTH((t-from)/Math.max(1,to-from)))})`,filter:"blur(26px) brightness(.40) saturate(1.12)"}}>
      <Img src={mediaFile(bgImg)} style={{width:"100%",height:"100%",objectFit:"cover",objectPosition:activeSlide.crop||"50% 50%"}}/>
    </AbsoluteFill>}
    <AbsoluteFill style={{background:`radial-gradient(980px 680px at 24% 20%,${rgba(activeTone.glow,.24)},transparent 66%),radial-gradient(820px 620px at 82% 85%,rgba(120,172,236,.15),transparent 68%),linear-gradient(165deg,rgba(16,13,10,.58) 0%,rgba(10,9,8,.76) 100%)`}}/>

    {/* 主安全舞台区（完全避开右上圆窗、底部字幕和平台区） */}
    <div style={{position:"absolute",left:bx,top:by,width:bw,height:bh}}>
      {title&&<div style={{height:headH,display:"flex",alignItems:"center",gap:16,opacity:headP,transform:`translate3d(0,${(1-headP)*16}px,0)`}}>
        <div style={{
          display:"inline-flex",alignItems:"center",gap:10,padding:"8px 18px",borderRadius:99,
          ...frostedPill(activeTone.glow,true,12),color:activeTone.hi,fontSize:20,fontWeight:900,letterSpacing:1.5,
        }}>
          <span style={{width:8,height:8,borderRadius:"50%",background:activeTone.hi,boxShadow:`0 0 10px ${activeTone.a}`}}/>
          场景实拍卡片流
        </div>
        <div style={{fontSize:fit(title,land?48:44,bw-280),fontWeight:900,lineHeight:1.12,...gradText(INK_TEXT),filter:"drop-shadow(0 6px 16px rgba(0,0,0,.55))"}}>{title}</div>
      </div>}

      {/* 3D 透视磨砂卡片流舞台 */}
      <div style={{
        position:"relative",width:bw,height:stageH,overflow:"hidden",
        WebkitMaskImage:edgeFade,maskImage:edgeFade,
        perspective:1850,perspectiveOrigin:`${cx}px 50%`,
      }}>
        {visible.map(({sl,i,pos})=>{
          const a=Math.abs(pos),sg=Math.sign(pos)||1,a1=Math.min(a,1);
          const dx=sg*(stepX*a1+Math.max(0,a-1)*stepX*.48);
          const sc=1-(land?.20:.28)*a1;
          const rot=-sg*(land?13:15)*a1;
          const cardOp=enter(t,from+.06,.4)*(a<=1?1:Math.max(0,1-(a-1)/.85));
          const bright=1-.24*a1;
          const active=a<.38;
          const slTone=slideTones[i]||tone;
          const vizKind:Viz=GLYPH_VIZ[sl.glyph||"building"]||(i===0?"radius":i===1?"floors":"stars");
          const mediaScale=1.08-enter(t,sl.at,5.5,EASE.move)*.06;

          return <div key={i} style={{
            position:"absolute",left:cx-cardW/2,top:cy-cardH/2,width:cardW,height:cardH,zIndex:Math.round(30-a*10),
            opacity:cardOp,
            transform:`translate3d(${dx.toFixed(1)}px,${(a1*12).toFixed(1)}px,0) rotateY(${rot.toFixed(2)}deg) scale(${sc.toFixed(4)})`,
            filter:`brightness(${bright.toFixed(3)}) saturate(${(1-.14*a1).toFixed(3)})`,
            borderRadius:28,overflow:"hidden",
            border:`1.5px solid ${rgba(slTone.glow,active?.62:.24)}`,
            boxShadow:active
              ?`0 32px 68px -18px rgba(0,0,0,.78),0 0 42px ${rgba(slTone.glow,.28)},inset 0 1.5px 0 rgba(255,252,245,.46)`
              :`0 18px 40px -16px rgba(0,0,0,.62)`,
            background:"rgba(18,15,12,.7)",
          }}>
            {/* 实景照片或视频主体 */}
            <div style={{position:"absolute",inset:0,overflow:"hidden"}}>
              <Media image={sl.image} video={sl.video} videoStart={sl.videoStart} from={from} t={t} crop={sl.crop} scale={mediaScale}/>
            </div>
            {/* 底部渐变可读暗角 */}
            <div style={{position:"absolute",inset:0,background:"linear-gradient(180deg,rgba(12,10,8,.12) 0%,transparent 36%,rgba(10,9,8,.72) 78%,rgba(10,9,8,.9) 100%)"}}/>

            {/* 左上角磨砂序号徽章 */}
            <div style={{
              position:"absolute",left:22,top:22,display:"inline-flex",alignItems:"center",gap:10,padding:"7px 16px",borderRadius:99,
              ...frostedPill(slTone.glow,active,12),color:slTone.hi,fontSize:20,fontWeight:900,letterSpacing:1.2,
            }}>
              <span>0{i+1}</span>
              {sl.label&&<span style={{opacity:.86,fontWeight:800}}>{sl.label}</span>}
            </div>

            {/* 底部通透磨砂信息玻璃条 */}
            <div style={{
              position:"absolute",left:18,right:18,bottom:18,borderRadius:20,padding:"16px 20px",boxSizing:"border-box",
              display:"flex",alignItems:"center",justifyContent:"space-between",gap:16,
              background:`linear-gradient(138deg,${slTone.card[0]} 0%,rgba(20,17,14,.56) 60%,rgba(12,10,8,.72) 100%)`,
              backdropFilter:active?"blur(16px) saturate(148%)":undefined,
              WebkitBackdropFilter:active?"blur(16px) saturate(148%)":undefined,
              border:`1px solid ${rgba(slTone.glow,active?.48:.22)}`,
              boxShadow:"inset 0 1px 0 rgba(255,252,245,.36),0 12px 26px rgba(0,0,0,.42)",
            }}>
              <div style={{display:"flex",alignItems:"center",gap:14,minWidth:0}}>
                <IconBadge glyph={sl.glyph||"pin"} size={24} color={slTone.hi} glow={slTone.glow} active={active} t={t}/>
                <CountCtx.Provider value={sl.countDeadline??Infinity}>
                  <div style={{fontSize:fit(sl.text||"",land?42:40,cardW-180),fontWeight:900,lineHeight:1.14,filter:"drop-shadow(0 4px 12px rgba(0,0,0,.55))"}}>
                    <SmartText text={sl.text||""} t={t} at={sl.at} fill={active?slTone.text:INK_TEXT}/>
                  </div>
                </CountCtx.Provider>
              </div>
              {active&&<div style={{
                width:62,height:62,borderRadius:16,flexShrink:0,display:"grid",placeItems:"center",padding:8,boxSizing:"border-box",
                background:`radial-gradient(circle,${rgba(slTone.glow,.24)},rgba(12,10,8,.68))`,
                border:`1px solid ${rgba(slTone.glow,.32)}`,
              }}>
                <VizArt kind={vizKind} t={t} at={sl.at} w={44} h={44} ratio={sl.text?numberOf(sl.text)?.ratio:undefined} glyph={sl.glyph||"pin"}/>
              </div>}
            </div>
            {active&&<SweepBeam t={t} at={sl.at+.18} tone={slTone} radius={28}/>}
          </div>;
        })}
      </div>

      {/* 底部流进度胶囊指示器 */}
      <div style={{height:dotsH,display:"flex",alignItems:"center",justifyContent:"center",gap:10}}>
        {slides.map((_,i)=>{
          const dist=Math.min(1,Math.abs(i-k));
          const dotW=Math.round(mix(34,10,dist));
          const slTone=slideTones[i]||tone;
          return <div key={i} style={{
            width:dotW,height:8,borderRadius:99,
            background:dist<.45?slTone.hi:"rgba(255,255,255,.24)",
            boxShadow:dist<.45?`0 0 12px ${slTone.a}`:undefined,
          }}/>;
        })}
      </div>
    </div>

    {flashOp>.01&&<AbsoluteFill style={{pointerEvents:"none",mixBlendMode:"screen",opacity:flashOp}}>
      <div style={{position:"absolute",top:-120,bottom:-120,width:"38%",left:`${mix(-45,125,flashP)}%`,transform:"skewX(-18deg)",background:`linear-gradient(90deg,transparent,${rgba(activeTone.glow,.55)} 48%,rgba(255,250,235,.5) 52%,transparent)`}}/>
    </AbsoluteFill>}
  </AbsoluteFill></ToneCtx.Provider>;
};

// =========================================================================
// B-ROLL 体系 B：GuidedBoard（全屏讲解 MG 动画画布，支持 steps / compare / funnel 三种编排 + 磨砂玻璃质感）
// =========================================================================
export const GuidedBoard:React.FC<{
  theme?:BoardTheme;boardLayout?:BoardLayout;title?:string;image?:string;box:Box;t:number;from:number;to:number;start:number;end:number;tone:Tone;cues:Cue[];
}>=({theme="gold",boardLayout="steps",title,image,box:[bx,by,bw,bh],t,from,to,start,tone,cues})=>{
  const inP=SMOOTH((t-from+.18)/.44);
  const outP=1-SMOOTH((t-to+.06)/.54);
  const vis=inP*outP;
  if(vis<=.001)return null;

  const paper=theme==="paper";
  const clipPct=Math.round(mix(100,0,inP));
  const breath=.88+.12*Math.sin((t-from)*1.4);
  const iceGlow=[120,172,236] as const;
  const inkMain=paper?"#1C1712":C.ink;
  const accentCol=paper?"#B46B22":tone.hi;
  const accentGlow=paper?([196,124,46] as const):tone.glow;
  const count=Math.max(1,cues.length);
  let activeIdx=0;
  cues.forEach((c,i)=>{if(t>=c.at)activeIdx=i;});

  const headP=enter(t,start+.04,.46,EASE.out);
  const flashP=interpolate(t,[from-.1,from+.38],[0,1],{...CLAMP,easing:EASE.move});
  const flashOp=Math.sin(flashP*Math.PI)*.36;
  const stageTop=title?142:34;
  const stageH=bh-stageTop-24;
  const badgeLabel=boardLayout==="compare"?"机制对比拆解":boardLayout==="funnel"?"因果与流向动画":"核心逻辑拆解";

  const glassStyle=(gl:readonly number[],isCur:boolean,isLast:boolean):React.CSSProperties=>({
    background:paper
      ?isLast&&isCur?"linear-gradient(150deg,rgba(255,253,249,.92) 0%,rgba(248,239,224,.84) 100%)":"linear-gradient(150deg,rgba(255,255,255,.86) 0%,rgba(247,242,233,.78) 100%)"
      :isLast&&isCur
        ?`linear-gradient(142deg,${rgba(tone.glow,.36)} 0%,rgba(34,27,18,.58) 56%,rgba(16,13,10,.70) 100%)`
        :`linear-gradient(142deg,${rgba(gl,isCur?.28:.14)} 0%,rgba(26,22,18,.52) 56%,rgba(12,10,8,.66) 100%)`,
    backdropFilter:"blur(16px) saturate(145%)",
    WebkitBackdropFilter:"blur(16px) saturate(145%)",
    border:`1.5px solid ${rgba(gl,isCur?(paper?.62:.62):(paper?.26:.24))}`,
    boxShadow:paper
      ?isCur?`0 24px 48px -16px rgba(60,42,18,.22),inset 0 1.5px 0 rgba(255,255,255,.95)`:"0 14px 32px -14px rgba(60,42,18,.12),inset 0 1px 0 rgba(255,255,255,.8)"
      :isCur?`0 28px 56px -16px rgba(0,0,0,.68),0 0 38px ${rgba(gl,.24)},inset 0 1.5px 0 rgba(255,252,245,.42)`:"0 16px 34px -14px rgba(0,0,0,.52),inset 0 1px 0 rgba(255,255,255,.18)",
  });

  return <ToneCtx.Provider value={tone}><AbsoluteFill style={{
    opacity:vis,overflow:"hidden",
    clipPath:inP<.99?`polygon(0 0, ${100-clipPct}% 0, ${Math.max(0,108-clipPct)}% 100%, 0 100%)`:undefined,
    background:paper
      ?"radial-gradient(1200px 800px at 18% 12%,rgba(232,190,126,.22),transparent 62%),radial-gradient(900px 700px at 85% 88%,rgba(156,196,240,.14),transparent 64%),linear-gradient(160deg,#FAF6EE 0%,#F2EADF 56%,#E9DFD0 100%)"
      :`radial-gradient(1100px 760px at 18% 12%,${rgba(tone.glow,.24*breath)},transparent 62%),radial-gradient(960px 820px at 84% 88%,rgba(120,172,236,.16),transparent 62%),linear-gradient(160deg,#1F1A15 0%,#13100D 55%,#0C0A08 100%)`,
  }}>
    {/* 可选场景柔焦底图，增强磨砂玻璃景深折射 */}
    {image&&!paper&&<AbsoluteFill style={{overflow:"hidden",opacity:.26,filter:"blur(22px) saturate(1.1)",transform:`scale(${mix(1.1,1.18,SMOOTH((t-from)/Math.max(1,to-from)))})`}}>
      <Img src={image} style={{width:"100%",height:"100%",objectFit:"cover"}}/>
    </AbsoluteFill>}
    {/* 柔和大光球装饰背景，衬托磨砂玻璃通透感 */}
    <div style={{position:"absolute",left:-140,top:-160,width:680,height:680,borderRadius:"50%",background:`radial-gradient(circle,${rgba(accentGlow,paper?.16:.24)},transparent 68%)`,transform:`translate3d(${Math.sin(t*.3)*24}px,${Math.cos(t*.25)*16}px,0)`}}/>
    <div style={{position:"absolute",right:-120,bottom:-180,width:620,height:620,borderRadius:"50%",background:`radial-gradient(circle,${rgba(iceGlow,paper?.14:.18)},transparent 68%)`,transform:`translate3d(${Math.cos(t*.25)*20}px,${Math.sin(t*.2)*14}px,0)`}}/>

    {/* 主安全内容区 */}
    <div style={{position:"absolute",left:bx,top:by,width:bw,height:bh}}>
      {title&&<div style={{opacity:headP,transform:`translate3d(0,${(1-headP)*22}px,0)`}}>
        <div style={{display:"inline-flex",alignItems:"center",gap:10,padding:"6px 16px",borderRadius:99,marginBottom:12,background:rgba(accentGlow,paper?.14:.22),border:`1px solid ${rgba(accentGlow,.42)}`,color:accentCol,fontSize:20,fontWeight:800,letterSpacing:1.6}}>
          <span style={{width:8,height:8,borderRadius:"50%",background:accentCol}}/>
          {badgeLabel}
        </div>
        <div style={{fontSize:fit(title,62,bw-40),fontWeight:900,lineHeight:1.12,letterSpacing:-.5,color:inkMain,...(paper?{}:gradText(INK_TEXT)),filter:paper?"none":"drop-shadow(0 8px 20px rgba(0,0,0,.5))"}}>
          {title}
        </div>
        <div style={{marginTop:10,width:Math.round(140*headP),height:5,borderRadius:99,background:`linear-gradient(90deg,${accentCol},${rgba(accentGlow,.15)})`}}/>
      </div>}

      {/* 模式 1：compare（双侧机制对照 + 底部结论收束；9:16 竖屏自动切换为上下对照，文字更舒展） */}
      {boardLayout==="compare"&&(()=>{
        const portraitBoard=bh>bw;
        const hasConcl=cues.length>=3;
        const conclH=hasConcl?(portraitBoard?112:130):0;
        const mainH=stageH-conclH-(hasConcl?22:0);
        const vsP=cues[1]?enter(t,cues[1].at+.04,.46,EASE.back):0;
        const rowGap=26;
        const rowH=Math.floor((mainH-rowGap)/2);
        const colGap=48;
        const colW=Math.floor((bw-colGap)/2);
        return <>
          {cues.slice(0,2).map((cue,i)=>{
            const p=enter(t,cue.at,.52,EASE.back),soft=enter(t,cue.at,.38,EASE.out);
            const isNew=i===1,isCur=activeIdx===i;
            const gl=isNew?accentGlow:iceGlow;
            const col=isNew?accentCol:(paper?"#2F639D":C.iceHi);
            const vizKind:Viz=GLYPH_VIZ[cue.glyph||"doc"]||(isNew?"stars":"bars");
            const strike=isNew?0:(cues[1]?enter(t,cues[1].at+.18,.42,EASE.move):0);
            if(portraitBoard){
              const vizSz=Math.min(116,rowH-44);
              return <div key={i} style={{
                position:"absolute",left:0,top:stageTop+i*(rowH+rowGap),width:bw,height:rowH,borderRadius:26,padding:"20px 26px",boxSizing:"border-box",overflow:"hidden",
                display:"flex",alignItems:"center",justifyContent:"space-between",gap:20,
                ...glassStyle(gl,isCur,isNew),
                opacity:soft*(isCur||hasConcl&&activeIdx===2?1:.8),
                transform:`translate3d(0,${(1-p)*(i===0?-22:22)}px,0) scale(${mix(.94,isCur?1.015:1,p)})`,
              }}>
                <div style={{flex:1,display:"flex",flexDirection:"column",gap:14,minWidth:0}}>
                  <div style={{display:"flex",alignItems:"center",gap:12}}>
                    <div style={{padding:"5px 14px",borderRadius:99,background:rgba(gl,paper?.16:.24),color:col,fontSize:19,fontWeight:900,letterSpacing:1.2}}>
                      {cue.label||(isNew?"真实逻辑":"表层误区")}
                    </div>
                    <Mark t={t} at={cue.at+.24} ok={isNew} size={34}/>
                  </div>
                  <div style={{position:"relative",display:"inline-block",alignSelf:"flex-start",fontSize:fit(cue.text,48,bw-vizSz-100),fontWeight:900,lineHeight:1.15,color:inkMain}}>
                    {paper?<span>{cue.text}</span>:<SmartText text={cue.text} t={t} at={cue.at} fill={isNew?GOLD_TEXT:INK_TEXT}/>}
                    {!isNew&&strike>0&&<div style={{position:"absolute",left:-6,right:-6,top:"52%",height:5,borderRadius:99,background:C.wine,transformOrigin:"0 50%",transform:`scaleX(${strike})`}}/>}
                  </div>
                </div>
                <div style={{
                  width:vizSz,height:vizSz,borderRadius:22,flexShrink:0,display:"grid",placeItems:"center",padding:12,boxSizing:"border-box",
                  background:paper?"radial-gradient(120% 100% at 30% 10%,rgba(54,44,34,.94),rgba(24,20,16,.98) 76%)":`radial-gradient(circle,${rgba(gl,.24)},rgba(12,10,8,.68))`,
                  border:`1.5px solid ${rgba(gl,.38)}`,
                }}>
                  <VizArt kind={vizKind} t={t} at={cue.at} w={vizSz-24} h={vizSz-24} ratio={numberOf(cue.text)?.ratio} glyph={cue.glyph||"doc"}/>
                </div>
                {!paper&&<SweepBeam t={t} at={cue.at+.14} tone={tone} radius={26}/>}
              </div>;
            }
            const vizSz=Math.min(156,Math.round(mainH*.38));
            return <div key={i} style={{
              position:"absolute",left:i*(colW+colGap),top:stageTop,width:colW,height:mainH,borderRadius:28,padding:"26px 28px",boxSizing:"border-box",overflow:"hidden",
              display:"flex",flexDirection:"column",justifyContent:"space-between",
              ...glassStyle(gl,isCur,isNew),
              opacity:soft*(isCur||hasConcl&&activeIdx===2?1:.8),
              transform:`translate3d(${(1-p)*(i===0?-28:28)}px,${isCur?-6:0}px,0) scale(${mix(.93,isCur?1.015:1,p)})`,
            }}>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                <div style={{padding:"6px 16px",borderRadius:99,background:rgba(gl,paper?.16:.24),color:col,fontSize:20,fontWeight:900,letterSpacing:1.2}}>
                  {cue.label||(isNew?"真实逻辑":"表层误区")}
                </div>
                <Mark t={t} at={cue.at+.24} ok={isNew} size={42}/>
              </div>
              <div style={{display:"grid",placeItems:"center",height:vizSz+10}}>
                <div style={{
                  width:vizSz,height:vizSz,borderRadius:24,display:"grid",placeItems:"center",padding:14,boxSizing:"border-box",
                  background:paper?"radial-gradient(120% 100% at 30% 10%,rgba(54,44,34,.94),rgba(24,20,16,.98) 76%)":`radial-gradient(circle,${rgba(gl,.24)},rgba(12,10,8,.68))`,
                  border:`1.5px solid ${rgba(gl,.38)}`,
                }}>
                  <VizArt kind={vizKind} t={t} at={cue.at} w={vizSz-28} h={vizSz-28} ratio={numberOf(cue.text)?.ratio} glyph={cue.glyph||"doc"}/>
                </div>
              </div>
              <div style={{position:"relative",textAlign:"center"}}>
                <div style={{display:"inline-block",position:"relative",fontSize:fit(cue.text,52,colW-64),fontWeight:900,lineHeight:1.15,color:inkMain}}>
                  {paper?<span>{cue.text}</span>:<SmartText text={cue.text} t={t} at={cue.at} fill={isNew?GOLD_TEXT:INK_TEXT}/>}
                  {!isNew&&strike>0&&<div style={{position:"absolute",left:-6,right:-6,top:"52%",height:5,borderRadius:99,background:C.wine,transformOrigin:"0 50%",transform:`scaleX(${strike})`}}/>}
                </div>
              </div>
              {!paper&&<SweepBeam t={t} at={cue.at+.14} tone={tone} radius={28}/>}
            </div>;
          })}
          {vsP>.01&&<div style={{
            position:"absolute",left:bw/2-28,top:portraitBoard?stageTop+rowH+rowGap/2-28:stageTop+mainH/2-28,width:56,height:56,borderRadius:"50%",zIndex:5,
            display:"grid",placeItems:"center",
            background:`linear-gradient(145deg,${accentCol},${paper?"#7A4614":tone.deep})`,
            color:paper?"#fff":"#1a140c",fontSize:19,fontWeight:900,
            boxShadow:`0 14px 32px rgba(0,0,0,.55),0 0 26px ${rgba(accentGlow,.55)}`,
            opacity:vsP,transform:`scale(${mix(.45,1,vsP)})`,
          }}>VS</div>}
          {hasConcl&&(()=>{
            const c=cues[2],p=enter(t,c.at,.52,EASE.back),soft=enter(t,c.at,.36,EASE.out);
            return <div style={{
              position:"absolute",left:0,top:stageTop+mainH+22,width:bw,height:conclH,borderRadius:24,padding:"0 28px",boxSizing:"border-box",overflow:"hidden",
              display:"flex",alignItems:"center",justifyContent:"center",gap:18,
              ...glassStyle(accentGlow,true,true),
              opacity:soft,transform:`translate3d(0,${(1-p)*24}px,0) scale(${mix(.94,1,p)})`,
            }}>
              <IconBadge glyph={c.glyph||"star"} size={28} color={accentCol} glow={accentGlow} active t={t} light={paper}/>
              <div style={{fontSize:fit(c.text,portraitBoard?44:50,bw-150),fontWeight:900,color:inkMain}}>
                {paper?<span>{c.text}</span>:<SmartText text={c.text} t={t} at={c.at} fill={GOLD_TEXT}/>}
              </div>
              {!paper&&<SweepBeam t={t} at={c.at+.16} tone={tone} radius={24}/>}
            </div>;
          })()}
        </>;
      })()}

      {/* 模式 2：funnel（因果漏斗 / 资金与决策流向组合动画） */}
      {boardLayout==="funnel"&&(()=>{
        const tierGap=count<=3?34:18;
        const tierH=Math.min(134,Math.floor((stageH-tierGap*(count-1))/count));
        const totalH=tierH*count+tierGap*(count-1);
        const startY=stageTop+Math.max(0,Math.round((stageH-totalH)/2));
        return <>
          <svg width={bw} height={bh} style={{position:"absolute",inset:0,pointerEvents:"none",overflow:"visible"}}>
            {cues.slice(1).map((cue,idx)=>{
              const draw=enter(t,cue.at-.08,.45,EASE.out);
              const y1=startY+(idx+1)*tierH+idx*tierGap-2;
              const y2=y1+tierGap+4;
              const midX=bw/2;
              const ph=((t-cue.at)*1.8)%1;
              return <g key={idx} opacity={draw}>
                <line x1={midX} y1={y1} x2={midX} y2={y2} stroke={rgba(accentGlow,.34)} strokeWidth={8} strokeLinecap="round"/>
                <line x1={midX} y1={y1} x2={midX} y2={mix(y1,y2,draw)} stroke={accentCol} strokeWidth={3.5} strokeLinecap="round"/>
                {draw>.75&&<circle cx={midX} cy={mix(y1,y2,ph<0?0:ph)} r={5} fill={paper?accentCol:"#fff"}/>}
              </g>;
            })}
          </svg>
          {cues.map((cue,i)=>{
            const p=enter(t,cue.at,.52,EASE.back),soft=enter(t,cue.at,.36,EASE.out);
            const isLast=i===count-1,isCur=activeIdx===i;
            const ratioW=count===1?.86:mix(1,.62,i/(count-1));
            const wRow=Math.round(bw*ratioW);
            const xRow=Math.round((bw-wRow)/2);
            const yRow=startY+i*(tierH+tierGap);
            const gl=i===1&&!isLast?iceGlow:accentGlow;
            const col=i===1&&!isLast?(paper?"#2F639D":C.iceHi):accentCol;
            const vizKind:Viz=GLYPH_VIZ[cue.glyph||"bank"]||(isLast?"stamp":"bars");
            const barP=enter(t,cue.at+.12,.68,EASE.out);
            return <div key={i} style={{
              position:"absolute",left:xRow,top:yRow,width:wRow,height:tierH,borderRadius:24,padding:"0 28px",boxSizing:"border-box",overflow:"hidden",
              display:"flex",alignItems:"center",justifyContent:"space-between",gap:20,
              ...glassStyle(gl,isCur,isLast),
              opacity:soft*(isCur?1:.82),
              transform:`translate3d(0,${(1-p)*22}px,0) scale(${mix(.94,isCur?1.02:1,p)})`,
            }}>
              <div style={{display:"flex",alignItems:"center",gap:18,minWidth:0}}>
                <div style={{padding:"6px 14px",borderRadius:99,background:rgba(gl,paper?.16:.24),color:col,fontSize:20,fontWeight:900,flexShrink:0}}>0{i+1}</div>
                <IconBadge glyph={cue.glyph} size={26} color={col} glow={gl} active={isCur} t={t} light={paper}/>
                <div style={{fontSize:fit(cue.text,isLast?46:40,wRow-270),fontWeight:900,color:inkMain}}>
                  {paper?<span>{cue.text}</span>:<SmartText text={cue.text} t={t} at={cue.at} fill={isLast?GOLD_TEXT:INK_TEXT}/>}
                </div>
              </div>
              <div style={{width:Math.min(82,tierH-26),height:Math.min(82,tierH-26),borderRadius:18,flexShrink:0,display:"grid",placeItems:"center",padding:8,boxSizing:"border-box",background:paper?"rgba(32,26,20,.92)":`radial-gradient(circle,${rgba(gl,.22)},rgba(12,10,8,.68))`,border:`1px solid ${rgba(gl,.36)}`}}>
                <VizArt kind={vizKind} t={t} at={cue.at} w={Math.min(62,tierH-44)} h={Math.min(62,tierH-44)} ratio={numberOf(cue.text)?.ratio} glyph={cue.glyph||"bank"}/>
              </div>
              {/* 底部能量推进线 */}
              <div style={{position:"absolute",left:0,right:0,bottom:0,height:4,background:paper?"rgba(28,23,18,.08)":"rgba(255,255,255,.08)"}}>
                <div style={{width:`${Math.round(barP*100)}%`,height:"100%",background:`linear-gradient(90deg,${rgba(gl,.45)},${col})`}}/>
              </div>
              {!paper&&<SweepBeam t={t} at={cue.at+.14} tone={tone} radius={24}/>}
            </div>;
          })}
        </>;
      })()}

      {/* 模式 3（默认）：steps（横屏为横向脉冲链路，9:16 竖屏自动切换为纵向高可读磨砂阶梯链路） */}
      {boardLayout==="steps"&&(()=>{
        const portraitBoard=bh>bw;
        if(portraitBoard){
          const rowGap=count>=4?18:24;
          const rowH=Math.min(182,Math.floor((stageH-rowGap*(count-1))/count));
          const railX=28;
          return <>
            {count>1&&<svg width={bw} height={bh} style={{position:"absolute",inset:0,pointerEvents:"none",overflow:"visible"}}>
              {cues.slice(1).map((cue,idx)=>{
                const draw=enter(t,cue.at-.08,.48,EASE.out);
                const y1=stageTop+(idx+1)*rowH+idx*rowGap-2;
                const y2=y1+rowGap+4;
                const ph=((t-cue.at)*1.6)%1;
                return <g key={idx} opacity={draw}>
                  <line x1={railX} y1={y1} x2={railX} y2={y2} stroke={rgba(accentGlow,.3)} strokeWidth={6} strokeLinecap="round"/>
                  <line x1={railX} y1={y1} x2={railX} y2={mix(y1,y2,draw)} stroke={accentCol} strokeWidth={3} strokeLinecap="round"/>
                  {draw>.8&&<circle cx={railX} cy={mix(y1,y2,ph<0?0:ph)} r={4.5} fill={paper?accentCol:"#fff"}/>}
                </g>;
              })}
            </svg>}
            {cues.map((cue,i)=>{
              const p=enter(t,cue.at,.52,EASE.back),soft=enter(t,cue.at,.38,EASE.out);
              const isLast=i===count-1,isCur=activeIdx===i;
              const yRow=stageTop+i*(rowH+rowGap);
              const gl=i===1&&!isLast?iceGlow:accentGlow;
              const col=i===1&&!isLast?(paper?"#2F639D":C.iceHi):accentCol;
              const vizKind:Viz=GLYPH_VIZ[cue.glyph||"doc"]||(i===0?"radius":i===1?"checklist":"bars");
              const vizSz=Math.min(104,rowH-34);
              return <div key={i} style={{
                position:"absolute",left:0,top:yRow,width:bw,height:rowH,borderRadius:24,padding:"0 24px",boxSizing:"border-box",overflow:"hidden",
                display:"flex",alignItems:"center",justifyContent:"space-between",gap:18,
                ...glassStyle(gl,isCur,isLast),
                opacity:soft*(isCur?1:.82),
                transform:`translate3d(0,${(1-p)*24}px,0) scale(${mix(.94,isCur?1.02:1,p)})`,
              }}>
                <div style={{display:"flex",alignItems:"center",gap:16,minWidth:0}}>
                  <div style={{padding:"6px 14px",borderRadius:99,background:rgba(gl,paper?.16:.24),color:col,fontSize:20,fontWeight:900,flexShrink:0}}>0{i+1}</div>
                  <IconBadge glyph={cue.glyph} size={24} color={col} glow={gl} active={isCur} t={t} light={paper}/>
                  <div style={{fontSize:fit(cue.text,46,bw-vizSz-220),fontWeight:900,lineHeight:1.15,color:inkMain}}>
                    {paper?<span>{cue.text}</span>:<SmartText text={cue.text} t={t} at={cue.at} fill={isLast?GOLD_TEXT:INK_TEXT}/>}
                  </div>
                </div>
                <div style={{width:vizSz,height:vizSz,borderRadius:20,flexShrink:0,display:"grid",placeItems:"center",padding:10,boxSizing:"border-box",background:paper?"rgba(32,26,20,.92)":`radial-gradient(circle,${rgba(gl,.24)},rgba(14,12,10,.68))`,border:`1.5px solid ${rgba(gl,paper?.45:.28)}`}}>
                  <VizArt kind={vizKind} t={t} at={cue.at} w={vizSz-20} h={vizSz-20} ratio={numberOf(cue.text)?.ratio} glyph={cue.glyph||"doc"}/>
                </div>
                <div style={{position:"absolute",left:0,right:0,bottom:0,height:4,background:paper?"rgba(28,23,18,.08)":"rgba(255,255,255,.08)"}}>
                  <div style={{width:`${mix(20,100,enter(t,cue.at+.1,.65,EASE.out))}%`,height:"100%",background:`linear-gradient(90deg,${rgba(gl,.45)},${col})`}}/>
                </div>
                {!paper&&<SweepBeam t={t} at={cue.at+.14} tone={tone} radius={24}/>}
              </div>;
            })}
          </>;
        }
        const gap=count>=4?24:count===3?34:42;
        const cardW=Math.floor((bw-gap*(count-1))/count);
        const cardH=Math.min(460,stageH-12);
        return <>
          {count>1&&<svg width={bw} height={bh} style={{position:"absolute",inset:0,pointerEvents:"none",overflow:"visible"}}>
            {cues.slice(1).map((cue,idx)=>{
              const draw=enter(t,cue.at-.08,.48,EASE.out);
              const x1=(idx+1)*cardW+idx*gap+2;
              const x2=x1+gap-4;
              const y=stageTop+Math.round(cardH*.48);
              const ph=((t-cue.at)*1.5)%1;
              const px=mix(x1,x2,ph<0?0:ph);
              return <g key={idx} opacity={draw}>
                <line x1={x1} y1={y} x2={x2} y2={y} stroke={rgba(accentGlow,.28)} strokeWidth={6} strokeLinecap="round"/>
                <line x1={x1} y1={y} x2={mix(x1,x2,draw)} y2={y} stroke={accentCol} strokeWidth={3} strokeLinecap="round"/>
                {draw>.8&&<circle cx={px} cy={y} r={5} fill={paper?accentCol:"#fff"}/>}
              </g>;
            })}
          </svg>}

          {cues.map((cue,i)=>{
            const p=enter(t,cue.at,.52,EASE.back);
            const soft=enter(t,cue.at,.38,EASE.out);
            const isLast=i===count-1;
            const isCur=activeIdx===i;
            const cx=i*(cardW+gap);
            const vizKind:Viz=GLYPH_VIZ[cue.glyph||"doc"]||(i===0?"radius":i===1?"checklist":"bars");
            const vizSize=Math.min(164,Math.round(cardW*.42));
            const gl=i===1&&!isLast?iceGlow:accentGlow;
            const col=i===1&&!isLast?(paper?"#2F639D":C.iceHi):accentCol;

            return <div key={i} style={{
              position:"absolute",left:cx,top:stageTop,width:cardW,height:cardH,borderRadius:28,padding:"24px 24px 26px",boxSizing:"border-box",overflow:"hidden",
              display:"flex",flexDirection:"column",justifyContent:"space-between",
              ...glassStyle(gl,isCur,isLast),
              opacity:soft*(isCur?1:.8),
              transform:`translate3d(0,${(1-p)*36+(isCur?-8:0)}px,0) scale(${mix(.92,isCur?1.02:1,p)})`,
            }}>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                <div style={{padding:"6px 14px",borderRadius:99,background:rgba(gl,paper?.16:.22),color:col,fontSize:20,fontWeight:900,letterSpacing:1}}>0{i+1}</div>
                <IconBadge glyph={cue.glyph} size={24} color={col} glow={gl} active={isCur} t={t} light={paper}/>
              </div>
              <div style={{display:"grid",placeItems:"center",height:vizSize+12}}>
                <div style={{
                  width:vizSize,height:vizSize,borderRadius:24,display:"grid",placeItems:"center",padding:14,boxSizing:"border-box",
                  background:paper?"radial-gradient(120% 100% at 30% 10%,rgba(54,44,34,.95),rgba(24,20,16,.98) 76%)":`radial-gradient(circle,${rgba(gl,.24)},rgba(14,12,10,.68))`,
                  border:`1.5px solid ${rgba(gl,paper?.45:.28)}`,
                  boxShadow:paper?`0 14px 28px -10px rgba(42,30,14,.32),inset 0 1px 0 rgba(255,244,225,.2)`:undefined,
                }}>
                  <VizArt kind={vizKind} t={t} at={cue.at} w={vizSize-28} h={vizSize-28} ratio={numberOf(cue.text)?.ratio} glyph={cue.glyph||"doc"}/>
                </div>
              </div>
              <div>
                <div style={{fontSize:fit(cue.text,46,cardW-48),fontWeight:900,lineHeight:1.15,textAlign:"center",color:inkMain}}>
                  {paper?<span>{cue.text}</span>:<SmartText text={cue.text} t={t} at={cue.at} fill={isLast?GOLD_TEXT:INK_TEXT}/>}
                </div>
                <div style={{marginTop:14,height:5,borderRadius:99,background:paper?"rgba(28,23,18,.08)":"rgba(255,255,255,.08)",overflow:"hidden"}}>
                  <div style={{width:`${mix(20,100,enter(t,cue.at+.1,.65,EASE.out))}%`,height:"100%",borderRadius:99,background:`linear-gradient(90deg,${rgba(gl,.45)},${col})`}}/>
                </div>
              </div>
              {!paper&&<SweepBeam t={t} at={cue.at+.14} tone={tone} radius={28}/>}
            </div>;
          })}
        </>;
      })()}
    </div>

    {flashOp>.01&&<AbsoluteFill style={{pointerEvents:"none",mixBlendMode:paper?"soft-light":"screen",opacity:flashOp}}>
      <div style={{position:"absolute",top:-120,bottom:-120,width:"38%",left:`${mix(-45,125,flashP)}%`,transform:"skewX(-18deg)",background:`linear-gradient(90deg,transparent,${rgba(accentGlow,.55)} 48%,rgba(255,250,235,.5) 52%,transparent)`}}/>
    </AbsoluteFill>}
  </AbsoluteFill></ToneCtx.Provider>;
};

// =========================================================================
// B-ROLL 体系 C：GuidedChart（财经博主专属数据图表与因果飞轮 MG 动画）
// 支持三种模式：
//   - trend：双曲线剪刀差趋势图（例如自住率下行 vs 租客流动上行、价值滞后走势）
//   - bars：阶梯对比金融柱状图（例如社区消费力/业态降级/品质衰减多柱对比）
//   - cycle：因果飞轮/恶性循环动态环（例如物业拖延 → 业主不配合 → 更难维护）
// =========================================================================
export const GuidedChart:React.FC<{
  chartKind?:ChartKind;theme?:BoardTheme;title?:string;image?:string;box:Box;t:number;from:number;to:number;start:number;end:number;tone:Tone;cues:Cue[];
}>=({chartKind="trend",theme="gold",title,image,box:[bx,by,bw,bh],t,from,to,start,tone,cues})=>{
  const inP=SMOOTH((t-from+.18)/.44);
  const outP=1-SMOOTH((t-to+.06)/.54);
  const vis=inP*outP;
  if(vis<=.001)return null;

  const paper=theme==="paper";
  const clipPct=Math.round(mix(100,0,inP));
  const breath=.88+.12*Math.sin((t-from)*1.4);
  const iceGlow=[120,172,236] as const;
  const wineGlow=[226,108,128] as const;
  const emeraldGlow=[82,208,168] as const;
  const inkMain=paper?"#1C1712":C.ink;
  const accentCol=paper?"#B46B22":tone.hi;
  const accentGlow=paper?([196,124,46] as const):tone.glow;
  let activeIdx=0;
  cues.forEach((c,i)=>{if(t>=c.at)activeIdx=i;});

  const headP=enter(t,start+.04,.44,EASE.out);
  const flashP=interpolate(t,[from-.1,from+.38],[0,1],{...CLAMP,easing:EASE.move});
  const flashOp=Math.sin(flashP*Math.PI)*.32;
  const headH=title?116:18;
  const stageTop=headH;
  const stageH=bh-headH-12;
  const badgeText=chartKind==="cycle"?"因果循环模型":chartKind==="bars"?"财经指标对比":"财经趋势拆解";

  return <ToneCtx.Provider value={tone}><AbsoluteFill style={{
    opacity:vis,overflow:"hidden",
    clipPath:inP<.99?`polygon(0 0, ${100-clipPct}% 0, ${Math.max(0,108-clipPct)}% 100%, 0 100%)`:undefined,
    background:paper
      ?"radial-gradient(1200px 800px at 18% 12%,rgba(232,190,126,.22),transparent 62%),linear-gradient(160deg,#FAF6EE 0%,#F2EADF 56%,#E8DEC9 100%)"
      :`radial-gradient(1080px 760px at 20% 18%,${rgba(accentGlow,.24*breath)},transparent 64%),radial-gradient(880px 720px at 84% 84%,rgba(82,208,168,.14),transparent 64%),linear-gradient(165deg,#13191F 0%,#0E1216 55%,#090B0E 100%)`,
  }}>
    {image&&!paper&&<AbsoluteFill style={{overflow:"hidden",opacity:.22,filter:"blur(24px) saturate(1.08)",transform:`scale(${mix(1.1,1.18,SMOOTH((t-from)/Math.max(1,to-from)))})`}}>
      <Img src={image} style={{width:"100%",height:"100%",objectFit:"cover"}}/>
    </AbsoluteFill>}
    <div style={{position:"absolute",left:-140,top:-160,width:620,height:620,borderRadius:"50%",background:`radial-gradient(circle,${rgba(accentGlow,paper?.14:.20)},transparent 68%)`}}/>
    <div style={{position:"absolute",right:-120,bottom:-160,width:580,height:580,borderRadius:"50%",background:`radial-gradient(circle,${rgba(emeraldGlow,paper?.10:.14)},transparent 68%)`}}/>

    <div style={{position:"absolute",left:bx,top:by,width:bw,height:bh}}>
      {title&&<div style={{opacity:headP,transform:`translate3d(0,${(1-headP)*18}px,0)`}}>
        <div style={{display:"inline-flex",alignItems:"center",gap:10,padding:"6px 16px",borderRadius:99,marginBottom:10,background:rgba(accentGlow,paper?.14:.22),border:`1px solid ${rgba(accentGlow,.44)}`,color:accentCol,fontSize:19,fontWeight:900,letterSpacing:1.6}}>
          <span style={{width:8,height:8,borderRadius:"50%",background:accentCol,boxShadow:`0 0 10px ${accentCol}`}}/>
          {badgeText}
        </div>
        <div style={{fontSize:fit(title,54,bw-24),fontWeight:900,lineHeight:1.12,color:inkMain,...(paper?{}:gradText(INK_TEXT)),filter:paper?"none":"drop-shadow(0 6px 16px rgba(0,0,0,.55))"}}>{title}</div>
      </div>}

      {/* 图表主玻璃容器 */}
      <div style={{
        position:"absolute",left:0,top:stageTop,width:bw,height:stageH,borderRadius:28,padding:"24px 26px",boxSizing:"border-box",overflow:"hidden",
        background:paper
          ?"linear-gradient(148deg,rgba(255,255,255,.88),rgba(246,239,228,.82))"
          :`linear-gradient(144deg,${tone.card[0]} 0%,rgba(17,22,28,.56) 54%,rgba(10,13,17,.72) 100%)`,
        backdropFilter:"blur(18px) saturate(150%)",
        WebkitBackdropFilter:"blur(18px) saturate(150%)",
        border:`1.5px solid ${rgba(accentGlow,paper?.35:.44)}`,
        boxShadow:paper?"0 22px 46px -16px rgba(48,34,14,.18)":"0 28px 56px -16px rgba(0,0,0,.68),inset 0 1.5px 0 rgba(255,252,245,.38)",
      }}>
        <div style={{position:"absolute",inset:0,pointerEvents:"none",backgroundImage:FROST_GRAIN,backgroundSize:"180px 180px",opacity:.08,mixBlendMode:"overlay"}}/>

        {/* 模式 A：trend（财经双曲线剪刀差趋势图） */}
        {chartKind==="trend"&&(()=>{
          const iw=bw-52,ih=stageH-48;
          const chartH=Math.round(ih*.62);
          const draw1=enter(t,(cues[0]?.at??start)+.05,.95,EASE.out);
          const draw2=enter(t,(cues[1]?.at??start+1.2)+.05,.95,EASE.out);
          const x0=24,x1=iw-24,yTop=26,yBot=chartH-22;
          const upPath=`M ${x0} ${yBot-22} C ${mix(x0,x1,.32)} ${yBot-34} ${mix(x0,x1,.58)} ${mix(yBot,yTop,.52)} ${x1} ${yTop+14}`;
          const dnPath=`M ${x0} ${yTop+28} C ${mix(x0,x1,.35)} ${yTop+38} ${mix(x0,x1,.62)} ${mix(yTop,yBot,.66)} ${x1} ${yBot-16}`;
          const upFill=`${upPath} L ${x1} ${yBot} L ${x0} ${yBot} Z`;
          const dnFill=`${dnPath} L ${x1} ${yBot} L ${x0} ${yBot} Z`;
          const bottomCues=cues.slice(0,3);
          return <div style={{position:"relative",width:"100%",height:"100%",display:"flex",flexDirection:"column",justifyContent:"space-between"}}>
            <div style={{position:"relative",width:iw,height:chartH}}>
              <svg width={iw} height={chartH} style={{overflow:"visible"}}>
                <defs>
                  <linearGradient id="trUp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="rgba(232,120,140,.34)"/><stop offset="100%" stopColor="rgba(232,120,140,0)"/></linearGradient>
                  <linearGradient id="trDn" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="rgba(232,194,122,.28)"/><stop offset="100%" stopColor="rgba(232,194,122,0)"/></linearGradient>
                </defs>
                {/* 极轻水平参考刻度线 */}
                {[0,.33,.66,1].map((r,idx)=><line key={idx} x1={x0} y1={mix(yTop,yBot,r)} x2={x1} y2={mix(yTop,yBot,r)} stroke={paper?"rgba(28,23,18,.1)":"rgba(255,255,255,.09)"} strokeWidth={1.2} strokeDasharray={idx===3?undefined:"6 6"}/>)}
                {/* 上行压力/流动曲线（珊瑚红） */}
                <path d={upFill} fill="url(#trUp)" opacity={draw1*.85}/>
                <path d={upPath} fill="none" stroke={rgba(wineGlow,.28)} strokeWidth={12} strokeLinecap="round" pathLength={1} strokeDasharray={`${draw1} 1`}/>
                <path d={upPath} fill="none" stroke="#F07B90" strokeWidth={4.5} strokeLinecap="round" pathLength={1} strokeDasharray={`${draw1} 1`}/>
                {draw1>.85&&<g opacity={draw1}>
                  <circle cx={x1} cy={yTop+14} r={12+Math.sin(t*5)*3} fill="rgba(240,123,144,.28)"/>
                  <circle cx={x1} cy={yTop+14} r={6} fill="#FFF2F5"/>
                </g>}
                {/* 下行价值/自住曲线（香槟金） */}
                <path d={dnFill} fill="url(#trDn)" opacity={draw2*.85}/>
                <path d={dnPath} fill="none" stroke={rgba(accentGlow,.28)} strokeWidth={12} strokeLinecap="round" pathLength={1} strokeDasharray={`${draw2} 1`}/>
                <path d={dnPath} fill="none" stroke={accentCol} strokeWidth={4.5} strokeLinecap="round" pathLength={1} strokeDasharray={`${draw2} 1`}/>
                {draw2>.85&&<g opacity={draw2}>
                  <circle cx={x1} cy={yBot-16} r={12+Math.sin(t*5+1)*3} fill={rgba(accentGlow,.32)}/>
                  <circle cx={x1} cy={yBot-16} r={6} fill="#FFFBF0"/>
                </g>}
              </svg>
              {/* 曲线端点浮动数据标签 */}
              {cues[0]&&(()=>{const raw=cues[0].label||cues[0].text;const txt=/[↑↓]/.test(raw)?raw:`↑ ${raw}`;return <div style={{position:"absolute",right:28,top:4,padding:"6px 14px",borderRadius:99,background:"rgba(240,123,144,.24)",border:"1px solid rgba(240,123,144,.6)",color:"#FFD6DE",fontSize:20,fontWeight:900,opacity:enter(t,cues[0].at+.2,.4)}}>{txt}</div>;})()}
              {cues[1]&&(()=>{const raw=cues[1].label||cues[1].text;const txt=/[↑↓]/.test(raw)?raw:`↓ ${raw}`;return <div style={{position:"absolute",right:28,bottom:28,padding:"6px 14px",borderRadius:99,background:rgba(accentGlow,.24),border:`1px solid ${rgba(accentGlow,.6)}`,color:accentCol,fontSize:20,fontWeight:900,opacity:enter(t,cues[1].at+.2,.4)}}>{txt}</div>;})()}
            </div>

            {/* 底部磨砂要点卡片组 */}
            <div style={{display:"flex",gap:14}}>
              {bottomCues.map((cue,i)=>{
                const p=enter(t,cue.at,.48,EASE.back),soft=enter(t,cue.at,.34,EASE.out);
                const isCur=activeIdx===i;
                const gl=i===0?wineGlow:i===1?accentGlow:iceGlow;
                const col=i===0?"#FFB8C6":i===1?accentCol:C.iceHi;
                return <div key={i} style={{
                  flex:1,borderRadius:18,padding:"14px 16px",boxSizing:"border-box",
                  background:isCur?`linear-gradient(140deg,${rgba(gl,.28)},rgba(255,255,255,.06))`:"rgba(255,255,255,.05)",
                  border:`1px solid ${rgba(gl,isCur?.56:.2)}`,
                  opacity:soft*(isCur?1:.8),transform:`translate3d(0,${(1-p)*18}px,0)`,
                }}>
                  <div style={{fontSize:16,fontWeight:800,color:col,marginBottom:6,letterSpacing:1}}>0{i+1}</div>
                  <div style={{fontSize:fit(cue.text,30,Math.floor(iw/bottomCues.length)-36),fontWeight:900,lineHeight:1.15,color:inkMain}}>
                    {paper?<span>{cue.text}</span>:<SmartText text={cue.text} t={t} at={cue.at} fill={isCur?GOLD_TEXT:INK_TEXT}/>}
                  </div>
                </div>;
              })}
            </div>
          </div>;
        })()}

        {/* 模式 B：bars（阶梯对比金融柱状图） */}
        {chartKind==="bars"&&(()=>{
          const count=Math.max(2,cues.length);
          const heights=count===4?[.92,.68,.44,.26]:count===3?[.90,.56,.28]:[.88,.36];
          return <div style={{position:"relative",width:"100%",height:"100%",display:"flex",flexDirection:"column",justifyContent:"space-between"}}>
            <div style={{flex:1,display:"flex",alignItems:"flex-end",justifyContent:"space-around",gap:22,padding:"36px 12px 14px",borderBottom:`2px solid ${paper?"rgba(28,23,18,.15)":"rgba(255,255,255,.14)"}`}}>
              {cues.map((cue,i)=>{
                const barP=enter(t,cue.at+.06,.78,EASE.out);
                const pop=enter(t,cue.at,.45,EASE.back);
                const isCur=activeIdx===i,isLast=i===count-1;
                const gl=isLast?wineGlow:i===0?emeraldGlow:accentGlow;
                const col=isLast?"#FF9EB0":i===0?"#7EE8C8":accentCol;
                const hPct=Math.round((heights[i]??.5)*barP*100);
                return <div key={i} style={{flex:1,height:"100%",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"flex-end",gap:12}}>
                  <div style={{
                    padding:"6px 14px",borderRadius:99,background:rgba(gl,.22),border:`1px solid ${rgba(gl,.52)}`,
                    color:col,fontSize:fit(cue.label||cue.text,24,Math.floor((bw-100)/count)),fontWeight:900,
                    opacity:pop,transform:`translate3d(0,${(1-pop)*16}px,0)`,whiteSpace:"nowrap",
                  }}>{cue.label||`阶段 0${i+1}`}</div>
                  <div style={{width:"76%",maxWidth:146,height:`${Math.max(12,hPct)}%`,borderRadius:"18px 18px 8px 8px",position:"relative",overflow:"hidden",
                    background:`linear-gradient(180deg,${col} 0%,${rgba(gl,.36)} 100%)`,
                    boxShadow:isCur?`0 0 32px ${rgba(gl,.48)},inset 0 2px 0 rgba(255,255,255,.55)`:`inset 0 1px 0 rgba(255,255,255,.35)`,
                  }}>
                    <div style={{position:"absolute",inset:0,background:"linear-gradient(125deg,rgba(255,255,255,.26),transparent 48%)"}}/>
                  </div>
                </div>;
              })}
            </div>
            <div style={{display:"flex",justifyContent:"space-around",gap:14,paddingTop:16}}>
              {cues.map((cue,i)=>{
                const soft=enter(t,cue.at,.36,EASE.out),isCur=activeIdx===i;
                return <div key={i} style={{flex:1,textAlign:"center",opacity:soft*(isCur?1:.76)}}>
                  <div style={{fontSize:fit(cue.text,32,Math.floor((bw-80)/count)),fontWeight:900,color:inkMain}}>
                    {paper?<span>{cue.text}</span>:<SmartText text={cue.text} t={t} at={cue.at} fill={isCur?GOLD_TEXT:INK_TEXT}/>}
                  </div>
                </div>;
              })}
            </div>
          </div>;
        })()}

        {/* 模式 C：cycle（因果飞轮 / 恶性循环旋转闭环 MG 动画） */}
        {chartKind==="cycle"&&(()=>{
          const iw=bw-52,ih=stageH-48;
          const ringCues=cues.slice(0,3);
          const conclCue=cues[3];
          const cx=iw/2,cy=ih*(conclCue?.42:.5);
          const rx=Math.min(iw*.34,255),ry=Math.min(ih*(conclCue?.28:.33),190);
          const angles=[-Math.PI/2,Math.PI/6,Math.PI*5/6];
          const rotPhase=(t-from)*.65;
          const coreCue=conclCue||cues.at(-1);
          const corePop=coreCue?enter(t,coreCue.at,.5,EASE.back):enter(t,start+.4,.5,EASE.back);
          return <div style={{position:"relative",width:"100%",height:"100%"}}>
            <svg width={iw} height={ih} style={{position:"absolute",inset:0,overflow:"visible",pointerEvents:"none"}}>
              <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke={rgba(wineGlow,.22)} strokeWidth={10}/>
              <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke="#F07B90" strokeWidth={3.5} strokeDasharray="24 14" strokeDashoffset={-rotPhase*68}/>
              {[0,1,2].map(k=>{
                const ang=rotPhase*1.6+k*(Math.PI*2/3);
                const px=cx+Math.cos(ang)*rx,py=cy+Math.sin(ang)*ry;
                return <circle key={k} cx={px} cy={py} r={6} fill="#FFE3E8" style={{filter:"drop-shadow(0 0 10px #F07B90)"}}/>;
              })}
            </svg>
            {/* 中央核心警示飞轮 */}
            <div style={{
              position:"absolute",left:cx-108,top:cy-46,width:216,height:92,borderRadius:99,
              display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:4,
              background:"linear-gradient(140deg,rgba(164,42,64,.72),rgba(52,16,24,.86))",
              border:"2px solid rgba(255,158,176,.72)",
              boxShadow:`0 16px 34px rgba(0,0,0,.6),0 0 ${24+8*Math.sin(t*4)}px rgba(240,123,144,.45)`,
              opacity:corePop,transform:`scale(${mix(.78,1,corePop)})`,
            }}>
              <div style={{fontSize:16,fontWeight:900,color:"#FFD4DC",letterSpacing:2}}>负向闭环</div>
              <div style={{fontSize:fit(conclCue?.text||"恶性循环",28,186),fontWeight:900,color:"#FFF9F5"}}>{conclCue?.text||"恶性循环"}</div>
            </div>
            {/* 三个环绕磨砂节点 */}
            {ringCues.map((cue,i)=>{
              const p=enter(t,cue.at,.52,EASE.back),soft=enter(t,cue.at,.36,EASE.out);
              const isCur=activeIdx===i;
              const a=angles[i];
              const nw=Math.min(286,Math.round(iw*.42)),nh=94;
              const nx=cx+Math.cos(a)*rx-nw/2,ny=cy+Math.sin(a)*ry-nh/2;
              const gl=isCur?wineGlow:accentGlow;
              return <div key={i} style={{
                position:"absolute",left:Math.max(4,Math.min(iw-nw-4,nx)),top:Math.max(4,Math.min(ih-nh-4,ny)),width:nw,height:nh,borderRadius:22,padding:"0 18px",boxSizing:"border-box",
                display:"flex",alignItems:"center",gap:12,
                background:isCur?"linear-gradient(140deg,rgba(156,48,68,.62),rgba(26,18,22,.82))":"linear-gradient(140deg,rgba(46,40,36,.72),rgba(18,16,15,.84))",
                border:`1.5px solid ${rgba(gl,isCur?.68:.32)}`,
                boxShadow:isCur?`0 16px 32px rgba(0,0,0,.65),0 0 26px ${rgba(gl,.36)}`:"0 12px 24px rgba(0,0,0,.5)",
                opacity:soft,transform:`scale(${mix(.82,isCur?1.04:1,p)})`,
              }}>
                <div style={{width:34,height:34,borderRadius:"50%",flexShrink:0,display:"grid",placeItems:"center",background:rgba(gl,.28),color:isCur?"#FFD4DC":accentCol,fontSize:16,fontWeight:900}}>0{i+1}</div>
                <div style={{fontSize:fit(cue.text,30,nw-76),fontWeight:900,lineHeight:1.15,color:inkMain}}>
                  <SmartText text={cue.text} t={t} at={cue.at} fill={isCur?GOLD_TEXT:INK_TEXT}/>
                </div>
              </div>;
            })}
          </div>;
        })()}
        <SweepBeam t={t} at={start+.25} tone={tone} radius={28}/>
      </div>
    </div>

    {flashOp>.01&&<AbsoluteFill style={{pointerEvents:"none",mixBlendMode:paper?"soft-light":"screen",opacity:flashOp}}>
      <div style={{position:"absolute",top:-120,bottom:-120,width:"38%",left:`${mix(-45,125,flashP)}%`,transform:"skewX(-18deg)",background:`linear-gradient(90deg,transparent,${rgba(accentGlow,.55)} 48%,rgba(255,250,235,.5) 52%,transparent)`}}/>
    </AbsoluteFill>}
  </AbsoluteFill></ToneCtx.Provider>;
};

export const GuidedGraphic:React.FC<Props>=({visual,anchor="left",title,image,boxes,t,start,end,tone,cues})=>{
  // board / card-stream / chart 由独立全屏 B-roll 组件在背景层级渲染
  if(visual==="board"||visual==="card-stream"||visual==="chart")return null;
  const primaryBox=boxes[0];
  if(!primaryBox)return null;
  const [x,y,w,h]=primaryBox;
  const incoming=enter(t,start,.46,EASE.out);
  const leaving=1-interpolate(t,[end-.34,end],[0,1],{...CLAMP,easing:EASE.exit});
  const visibility=incoming*leaving;
  if(visibility<=.001)return null;

  const exitDy=(1-leaving)*-18;
  const enterScale=mix(.94,1,incoming)*mix(.97,1,leaving);
  const floatY=Math.sin((t-start)*1.4)*2.5*incoming;
  const localTimes=cues.map(c=>enter(t,c.at,.48,EASE.back));
  const localSoft=cues.map(c=>enter(t,c.at,.38,EASE.out));
  let activeIdx=0;
  cues.forEach((c,i)=>{if(t>=c.at)activeIdx=i;});

  const isRightSide=anchor==="right"||anchor==="shoulder-right";
  const slideDir=isRightSide?1:-1;
  const outer:React.CSSProperties={
    position:"absolute",left:x,top:y,width:w,height:h,opacity:visibility,
    transform:`translate3d(0,${(1-incoming)*24+exitDy+floatY}px,0) scale(${enterScale})`,
    transformOrigin:"50% 55%",
    fontWeight:800,
  };
  const iceGlow=[120,172,236] as const;

  // =========================================================================
  // 轻量级非卡片样式 A：kinetic（无框动态大字 / 金句爆字 + 磨砂眉标 + 荧光笔流光下划线）
  // =========================================================================
  if(visual==="kinetic"){
    const align=isRightSide?"flex-end":"flex-start";
    const textAlign=isRightSide?"right":"left";
    return <ToneCtx.Provider value={tone}><div style={{
      ...outer,
      display:"flex",flexDirection:"column",justifyContent:"center",alignItems:align,gap:16,
    }}>
      {title&&<div style={{
        position:"relative",display:"inline-flex",alignItems:"center",gap:10,padding:"7px 18px",borderRadius:99,
        ...frostedPill(tone.glow,true,14),
        color:tone.hi,fontSize:22,fontWeight:900,letterSpacing:1.6,
        opacity:enter(t,start,.35,EASE.out),
        transform:`translate3d(${(1-incoming)*slideDir*24}px,0,0)`,
      }}>
        <span style={{width:8,height:8,borderRadius:"50%",background:tone.hi,boxShadow:`0 0 10px ${tone.a}`}}/>
        {title}
      </div>}
      {cues.map((cue,i)=>{
        const p=localTimes[i],soft=localSoft[i];
        const lineP=enter(t,cue.at+.14,.55,EASE.out);
        const isMain=i===0;
        const size=fit(cue.text,isMain?82:54,w-12);
        return <div key={i} style={{
          position:"relative",textAlign,opacity:soft,
          transform:`translate3d(${(1-p)*slideDir*34}px,${(1-p)*14}px,0) scale(${mix(.86,1,p)})`,
          transformOrigin:isRightSide?"100% 50%":"0% 50%",
        }}>
          <div style={{
            fontSize:size,fontWeight:900,lineHeight:1.12,letterSpacing:-1,
            filter:`drop-shadow(0 4px 12px rgba(0,0,0,.92)) drop-shadow(0 14px 28px rgba(0,0,0,.65))`,
          }}>
            <SmartText text={cue.text} t={t} at={cue.at} fill={isMain?GOLD_TEXT:tone.text}/>
          </div>
          {isMain&&<div style={{
            marginTop:8,height:8,borderRadius:99,marginLeft:isRightSide?"auto":0,
            width:`${Math.round(lineP*100)}%`,
            background:`linear-gradient(90deg,${tone.hi},${tone.a} 65%,${rgba(tone.glow,.2)})`,
            boxShadow:`0 0 18px ${rgba(tone.glow,.72)},0 4px 12px rgba(0,0,0,.55)`,
          }}/>}
        </div>;
      })}
    </div></ToneCtx.Provider>;
  }

  // =========================================================================
  // 轻量级非卡片样式 B：tags（悬浮磨砂玻璃胶囊标签组，一句弹一个质感标签，9:16 竖屏自动横向居中流排）
  // =========================================================================
  if(visual==="tags"){
    const wideBand=w>h*1.6;
    const align=wideBand?"center":isRightSide?"flex-end":"flex-start";
    return <ToneCtx.Provider value={tone}><div style={{
      ...outer,
      display:"flex",flexDirection:"column",justifyContent:"center",alignItems:align,gap:wideBand?16:14,
    }}>
      {title&&<div style={{
        display:"inline-flex",alignItems:"center",gap:8,fontSize:22,fontWeight:900,letterSpacing:1.6,color:tone.hi,
        textShadow:"0 3px 12px rgba(0,0,0,.9)",opacity:incoming,
      }}>
        <span style={{width:20,height:4,borderRadius:99,background:tone.hi,boxShadow:`0 0 10px ${tone.a}`}}/>
        {title}
      </div>}
      <div style={{
        display:"flex",flexDirection:wideBand?"row":"column",flexWrap:wideBand?"wrap":"nowrap",
        justifyContent:wideBand?"center":"flex-start",alignItems:align,gap:wideBand?14:14,width:wideBand?"100%":"auto",
      }}>
        {cues.map((cue,i)=>{
          const p=localTimes[i],soft=localSoft[i];
          const isCur=activeIdx===i;
          const gl=i%2===1?iceGlow:tone.glow;
          const col=i%2===1?C.iceHi:tone.hi;
          const staggerOffset=wideBand?0:(i%2===1?22:0)*(isRightSide?-1:1);
          const bob=Math.sin((t-cue.at)*2.2+i*1.3)*3;
          const fontSz=fit(cue.text,wideBand?(cues.length>=4?32:36):(cues.length>=4?30:36),wideBand?Math.floor(w/2)-96:w-118);
          return <div key={i} style={{
            position:"relative",display:"inline-flex",alignItems:"center",gap:12,
            padding:cues.length>=4?"10px 20px 10px 14px":"12px 24px 12px 14px",
            borderRadius:999,maxWidth:w,boxSizing:"border-box",overflow:"hidden",
            ...frostedPill(gl,isCur,14),
            opacity:soft*(isCur?1:.8),
            transform:`translate3d(${wideBand?0:(1-p)*slideDir*34+staggerOffset}px,${(wideBand?(1-p)*18:0)+bob}px,0) scale(${mix(.82,isCur?1.04:1,p)})`,
          }}>
            <div style={{position:"absolute",inset:0,pointerEvents:"none",backgroundImage:FROST_GRAIN,backgroundSize:"160px 160px",opacity:.08,mixBlendMode:"overlay"}}/>
            <IconBadge glyph={cue.glyph||"star"} size={cues.length>=4?18:22} color={col} glow={gl} active={isCur} t={t}/>
            <div style={{position:"relative",fontSize:fontSz,fontWeight:900,lineHeight:1.12,filter:"drop-shadow(0 3px 8px rgba(0,0,0,.55))"}}>
              <SmartText text={cue.text} t={t} at={cue.at} fill={isCur?(i%2===1?INK_TEXT:GOLD_TEXT):INK_TEXT}/>
            </div>
            {isCur&&<SweepBeam t={t} at={cue.at+.12} tone={tone} radius={999}/>}
          </div>;
        })}
      </div>
    </div></ToneCtx.Provider>;
  }

  // =========================================================================
  // 轻量级非卡片样式 C：ticker（无框动态词条流，沿发光细轨逐句点亮，9:16 竖屏自适应紧凑字号）
  // =========================================================================
  if(visual==="ticker"){
    const wideBand=w>h*1.6;
    const topBanner=anchor==="top";
    const align=topBanner?"center":isRightSide?"flex-end":"flex-start";
    const textAlign=topBanner?"center":isRightSide?"right":"left";
    const railP=cues.length>1?(activeIdx+1)/cues.length:1;
    if(topBanner){
      return <ToneCtx.Provider value={tone}><div style={{
        ...outer,
        display:"flex",flexDirection:"column",justifyContent:"center",alignItems:"center",gap:10,
      }}>
        <div style={{
          position:"relative",display:"inline-flex",flexDirection:"column",alignItems:"center",gap:8,
          padding:"14px 28px 16px",borderRadius:24,overflow:"hidden",maxWidth:w,boxSizing:"border-box",
          background:`linear-gradient(144deg,${rgba(tone.glow,.24)} 0%,rgba(18,22,28,.72) 55%,rgba(10,13,17,.84) 100%)`,
          backdropFilter:"blur(16px) saturate(148%)",WebkitBackdropFilter:"blur(16px) saturate(148%)",
          border:`1.5px solid ${rgba(tone.glow,.48)}`,
          boxShadow:`0 18px 40px -12px rgba(0,0,0,.68),0 0 28px ${rgba(tone.glow,.22)},inset 0 1.5px 0 rgba(255,252,245,.4)`,
        }}>
          {title&&<div style={{fontSize:19,fontWeight:900,letterSpacing:2,color:tone.hi,opacity:incoming}}>{title}</div>}
          {cues.map((cue,i)=>{
            const p=localTimes[i],soft=localSoft[i],isCur=activeIdx===i;
            const size=fit(cue.text,isCur?48:32,w-96);
            const hlP=enter(t,cue.at+.1,.42,EASE.out);
            return <div key={i} style={{
              position:"relative",textAlign:"center",opacity:soft*(isCur?1:.55),
              transform:`translate3d(0,${(1-p)*14}px,0) scale(${mix(.9,isCur?1.02:.95,p)})`,
            }}>
              <div style={{display:"inline-flex",alignItems:"center",gap:12}}>
                {cue.glyph&&<GlyphIcon name={cue.glyph} size={isCur?26:19} color={isCur?tone.hi:"rgba(246,242,234,.7)"} style={{filter:`drop-shadow(0 0 10px ${rgba(tone.glow,.65)})`}}/>}
                <div style={{fontSize:size,fontWeight:900,lineHeight:1.12,filter:"drop-shadow(0 4px 12px rgba(0,0,0,.85))"}}>
                  <SmartText text={cue.text} t={t} at={cue.at} fill={isCur?GOLD_TEXT:INK_TEXT}/>
                </div>
              </div>
              {isCur&&<div style={{marginTop:6,height:4,borderRadius:99,marginLeft:"auto",marginRight:"auto",width:`${Math.round(hlP*84)}%`,background:`linear-gradient(90deg,transparent,${tone.hi},transparent)`,boxShadow:`0 0 12px ${rgba(tone.glow,.65)}`}}/>}
            </div>;
          })}
        </div>
      </div></ToneCtx.Provider>;
    }
    return <ToneCtx.Provider value={tone}><div style={{
      ...outer,
      display:"flex",flexDirection:"column",justifyContent:"center",alignItems:align,gap:wideBand&&cues.length>=3?8:12,
      paddingLeft:isRightSide?0:24,paddingRight:isRightSide?24:0,boxSizing:"border-box",
    }}>
      <div style={{
        position:"absolute",top:"10%",bottom:"10%",left:isRightSide?undefined:4,right:isRightSide?4:undefined,
        width:4,borderRadius:99,background:"rgba(255,255,255,.16)",overflow:"hidden",
      }}>
        <div style={{
          width:"100%",height:`${Math.round(railP*100)}%`,borderRadius:99,
          background:`linear-gradient(180deg,${tone.hi},${C.iceHi})`,
          boxShadow:`0 0 14px ${tone.a}`,
        }}/>
      </div>
      {title&&<div style={{fontSize:21,fontWeight:900,letterSpacing:1.8,color:tone.hi,textShadow:"0 3px 10px rgba(0,0,0,.9)",opacity:incoming}}>{title}</div>}
      {cues.map((cue,i)=>{
        const p=localTimes[i],soft=localSoft[i];
        const isCur=activeIdx===i;
        const maxCur=wideBand&&cues.length>=4?42:56;
        const maxDim=wideBand&&cues.length>=4?28:36;
        const size=fit(cue.text,isCur?maxCur:maxDim,w-46);
        const hlP=enter(t,cue.at+.1,.42,EASE.out);
        return <div key={i} style={{
          position:"relative",textAlign,opacity:soft*(isCur?1:.52),
          transform:`translate3d(${(1-p)*slideDir*26}px,0,0) scale(${mix(.88,isCur?1.02:.94,p)})`,
          transformOrigin:isRightSide?"100% 50%":"0% 50%",
        }}>
          <div style={{display:"inline-flex",alignItems:"center",gap:10,flexDirection:isRightSide?"row-reverse":"row"}}>
            {cue.glyph&&<GlyphIcon name={cue.glyph} size={isCur?26:19} color={isCur?tone.hi:"rgba(246,242,234,.7)"} style={{filter:`drop-shadow(0 0 10px ${rgba(tone.glow,.65)})`}}/>}
            <div style={{fontSize:size,fontWeight:900,lineHeight:1.12,filter:"drop-shadow(0 4px 14px rgba(0,0,0,.95))"}}>
              <SmartText text={cue.text} t={t} at={cue.at} fill={isCur?GOLD_TEXT:INK_TEXT}/>
            </div>
          </div>
          {isCur&&<div style={{
            marginTop:5,height:5,borderRadius:99,marginLeft:isRightSide?"auto":0,
            width:`${Math.round(hlP*92)}%`,
            background:`linear-gradient(90deg,${tone.hi},${rgba(tone.glow,.15)})`,
            boxShadow:`0 0 14px ${rgba(tone.glow,.65)}`,
          }}/>}
        </div>;
      })}
    </div></ToneCtx.Provider>;
  }

  // =========================================================================
  // 轻量级非卡片样式 D：callout（磨砂晶球悬浮立体动态图标 + 无框短标）
  // =========================================================================
  if(visual==="callout"){
    const mainCue=cues[0];
    const p=localTimes[0]??incoming;
    const soft=localSoft[0]??incoming;
    const ringPhase=((t-(mainCue?.at??start))*0.65)%1;
    const bob=Math.sin((t-start)*2.8)*6;
    const orbSize=116;
    return <ToneCtx.Provider value={tone}><div style={{
      ...outer,
      display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:14,
    }}>
      <div style={{position:"relative",width:orbSize,height:orbSize,display:"grid",placeItems:"center",transform:`translate3d(0,${bob}px,0) scale(${mix(.62,1,p)})`,opacity:soft}}>
        {[0,1].map(k=>{
          const ph=(ringPhase+k*.5)%1;
          return <div key={k} style={{
            position:"absolute",inset:-ph*36,borderRadius:"50%",
            border:`2px solid ${rgba(tone.glow,(1-ph)*.48)}`,
            opacity:1-ph,pointerEvents:"none",
          }}/>;
        })}
        <div style={{
          width:orbSize,height:orbSize,borderRadius:"50%",display:"grid",placeItems:"center",
          background:`radial-gradient(110% 100% at 30% 18%,${rgba(tone.glow,.46)},rgba(34,27,19,.58) 64%,rgba(14,12,10,.72) 100%)`,
          backdropFilter:"blur(14px) saturate(150%)",
          WebkitBackdropFilter:"blur(14px) saturate(150%)",
          border:`1.5px solid ${rgba(tone.glow,.72)}`,
          boxShadow:`0 22px 44px -10px rgba(0,0,0,.72),0 0 36px ${rgba(tone.glow,.42)},inset 0 2px 0 rgba(255,252,245,.58)`,
        }}>
          <GlyphIcon name={mainCue?.glyph||"search"} size={56} color={tone.hi} style={{filter:`drop-shadow(0 0 12px ${rgba(tone.glow,.7)})`}}/>
        </div>
      </div>

      {title&&<div style={{position:"relative",fontSize:22,fontWeight:800,letterSpacing:2,color:tone.hi,textShadow:"0 3px 10px rgba(0,0,0,.9)",opacity:soft}}>{title}</div>}
      {cues.map((cue,i)=>{
        const cp=localTimes[i],cs=localSoft[i];
        return <div key={i} style={{
          position:"relative",fontSize:fit(cue.text,i===0?56:36,w-16),fontWeight:900,lineHeight:1.12,textAlign:"center",
          opacity:cs,transform:`translate3d(0,${(1-cp)*18}px,0)`,
          filter:"drop-shadow(0 4px 12px rgba(0,0,0,.95)) drop-shadow(0 12px 24px rgba(0,0,0,.65))",
        }}>
          <SmartText text={cue.text} t={t} at={cue.at} fill={i===0?GOLD_TEXT:INK_TEXT}/>
        </div>;
      })}
    </div></ToneCtx.Provider>;
  }

  // =========================================================================
  // 轻量级非卡片样式 E：stat（超大数字跳动指标 + 磨砂微图圆井，无笨重卡片壳）
  // =========================================================================
  if(visual==="stat"){
    const align=isRightSide?"flex-end":"flex-start";
    const textAlign=isRightSide?"right":"left";
    const mainCue=cues[0];
    const vizKind:Viz=GLYPH_VIZ[mainCue?.glyph||"bank"]||"donut";
    const ratio=mainCue?numberOf(mainCue.text)?.ratio:undefined;
    return <ToneCtx.Provider value={tone}><div style={{
      ...outer,
      display:"flex",flexDirection:"column",justifyContent:"center",alignItems:align,gap:12,
    }}>
      {title&&<div style={{position:"relative",display:"flex",alignItems:"center",gap:10,fontSize:24,fontWeight:900,letterSpacing:1.6,color:tone.hi,textShadow:"0 3px 12px rgba(0,0,0,.9)",opacity:incoming}}>
        <span style={{width:24,height:4,borderRadius:99,background:tone.hi,boxShadow:`0 0 12px ${tone.a}`}}/>
        {title}
      </div>}
      <div style={{position:"relative",display:"flex",alignItems:"center",gap:20,flexDirection:isRightSide?"row-reverse":"row"}}>
        <div style={{display:"flex",flexDirection:"column",alignItems:align,gap:10}}>
          {cues.map((cue,i)=>{
            const p=localTimes[i],soft=localSoft[i];
            const isMain=i===0;
            const maxW=w-(cues.length===1?132:20);
            const size=fit(cue.text,isMain?88:56,maxW);
            return <div key={i} style={{
              textAlign,opacity:soft,
              transform:`translate3d(${(1-p)*slideDir*26}px,0,0) scale(${mix(.84,1,p)})`,
              transformOrigin:isRightSide?"100% 50%":"0% 50%",
              filter:"drop-shadow(0 5px 14px rgba(0,0,0,.95)) drop-shadow(0 16px 32px rgba(0,0,0,.65))",
            }}>
              <div style={{fontSize:size,fontWeight:900,lineHeight:1.08,letterSpacing:-1.5}}>
                <SmartText text={cue.text} t={t} at={cue.at} fill={isMain?GOLD_TEXT:tone.text}/>
              </div>
            </div>;
          })}
        </div>
        {cues.length===1&&<div style={{
          width:112,height:112,borderRadius:"50%",display:"grid",placeItems:"center",flexShrink:0,
          background:`radial-gradient(circle,${rgba(tone.glow,.28)},rgba(16,13,10,.56) 72%)`,
          backdropFilter:"blur(14px) saturate(145%)",
          WebkitBackdropFilter:"blur(14px) saturate(145%)",
          border:`1.5px solid ${rgba(tone.glow,.48)}`,
          boxShadow:`0 16px 34px rgba(0,0,0,.55),0 0 28px ${rgba(tone.glow,.25)},inset 0 1.5px 0 rgba(255,252,245,.42)`,
          opacity:localSoft[0],transform:`scale(${mix(.72,1,localTimes[0])})`,
        }}>
          <VizArt kind={vizKind} t={t} at={mainCue?.at??start} w={84} h={84} ratio={ratio} glyph={mainCue?.glyph||"bank"}/>
        </div>}
      </div>
    </div></ToneCtx.Provider>;
  }

  // =========================================================================
  // 轻量级非卡片样式 F：stamp（磨砂琉璃观点印章 / 判定勾叉，惯性砸落 + 波纹扩散）
  // =========================================================================
  if(visual==="stamp"){
    const mainCue=cues[0];
    const at=mainCue?.at??start;
    const isNeg=negative(mainCue?.text||mainCue?.sourceText||title);
    const slam=interpolate(t,[at,at+.18,at+.32],[1.78,.93,1],{...CLAMP,easing:EASE.out});
    const op=enter(t,at,.14,EASE.out);
    const rot=interpolate(t,[at,at+.22],[-14,-5],{...CLAMP,easing:EASE.out});
    const wave=enter(t,at+.14,.62,EASE.out);
    const stampCol=isNeg?C.wine:tone.hi;
    const stampGlow=isNeg?([217,120,140] as const):tone.glow;

    return <ToneCtx.Provider value={tone}><div style={{
      ...outer,
      display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:14,
    }}>
      {wave>0&&wave<.99&&<div style={{
        position:"absolute",width:260+wave*160,height:120+wave*90,borderRadius:28,
        border:`3px solid ${rgba(stampGlow,(1-wave)*.65)}`,opacity:1-wave,pointerEvents:"none",
        transform:`rotate(${rot}deg)`,
      }}/>}
      {title&&<div style={{fontSize:22,fontWeight:900,letterSpacing:1.6,color:C.ink,textShadow:"0 3px 12px rgba(0,0,0,.95)",opacity:enter(t,start,.28)}}>{title}</div>}
      <div style={{
        position:"relative",padding:"18px 28px",borderRadius:22,overflow:"hidden",
        display:"flex",alignItems:"center",gap:16,
        background:isNeg
          ?"linear-gradient(142deg,rgba(148,42,62,.68),rgba(58,18,26,.76))"
          :`linear-gradient(142deg,${rgba(tone.glow,.46)},rgba(34,26,16,.66) 62%)`,
        backdropFilter:"blur(14px) saturate(148%)",
        WebkitBackdropFilter:"blur(14px) saturate(148%)",
        border:`2.5px solid ${stampCol}`,
        boxShadow:`0 24px 50px -12px rgba(0,0,0,.78),0 0 36px ${rgba(stampGlow,.42)},inset 0 1.5px 0 rgba(255,252,245,.42)`,
        opacity:op,
        transform:`scale(${slam}) rotate(${rot}deg)`,
      }}>
        <Mark t={t} at={at+.06} ok={!isNeg} size={46}/>
        <div style={{fontSize:fit(mainCue?.text||"",52,w-140),fontWeight:900,letterSpacing:1.5,color:"#FFF9EE",textShadow:"0 3px 10px rgba(0,0,0,.65)"}}>
          {mainCue?.text}
        </div>
        <SweepBeam t={t} at={at+.2} tone={tone} radius={22}/>
      </div>
      {cues[1]&&<div style={{
        fontSize:fit(cues[1].text,34,w-24),fontWeight:900,color:C.ink,textShadow:"0 3px 12px rgba(0,0,0,.95)",
        opacity:localSoft[1],transform:`translate3d(0,${(1-localTimes[1])*14}px,0)`,
      }}>{cues[1].text}</div>}
    </div></ToneCtx.Provider>;
  }

  // =========================================================================
  // 组合动效样式 G：combo（真人同屏 MG 动画组合舞台；9:16 竖屏自动切换为宽屏舒展双排布局）
  // =========================================================================
  if(visual==="combo"){
    const wideBand=w>h*1.6;
    const heroCue=cues[0];
    const midCues=cues.length>=3?cues.slice(1,-1):[];
    const finalCue=cues.length>=2?cues[cues.length-1]:undefined;
    const vizKind:Viz=GLYPH_VIZ[heroCue?.glyph||"doc"]||"donut";
    const heroP=localTimes[0]??incoming,heroSoft=localSoft[0]??incoming;
    const finalIdx=cues.length-1;
    const finalP=finalCue?localTimes[finalIdx]:0;
    const finalSoft=finalCue?localSoft[finalIdx]:0;
    const finalNeg=finalCue?negative(finalCue.text||finalCue.sourceText):false;
    const align=wideBand?"flex-start":isRightSide?"flex-end":"flex-start";
    const lineDraw=finalCue?enter(t,finalCue.at-.12,.45,EASE.out):0;

    if(wideBand){
      return <ToneCtx.Provider value={tone}><div style={{
        ...outer,
        display:"flex",flexDirection:"column",justifyContent:"center",gap:14,
      }}>
        {/* 顶排：磨砂矢量微图 + 主大字 + 磨砂眉标 */}
        {heroCue&&<div style={{display:"flex",alignItems:"center",gap:18,opacity:heroSoft,transform:`translate3d(${(1-heroP)*-24}px,0,0)`}}>
          <div style={{
            width:94,height:94,borderRadius:24,flexShrink:0,display:"grid",placeItems:"center",padding:10,boxSizing:"border-box",
            background:`linear-gradient(142deg,${tone.card[0]},rgba(16,13,10,.58))`,
            backdropFilter:"blur(16px) saturate(148%)",
            WebkitBackdropFilter:"blur(16px) saturate(148%)",
            border:`1.5px solid ${rgba(tone.glow,.52)}`,
            boxShadow:`0 16px 32px -10px rgba(0,0,0,.62),0 0 24px ${rgba(tone.glow,.25)},inset 0 1.5px 0 rgba(255,252,245,.42)`,
          }}>
            <VizArt kind={vizKind} t={t} at={heroCue.at} w={70} h={70} ratio={numberOf(heroCue.text)?.ratio} glyph={heroCue.glyph||"doc"}/>
          </div>
          <div style={{flex:1,minWidth:0}}>
            {title&&<div style={{
              display:"inline-flex",alignItems:"center",gap:8,padding:"4px 14px",borderRadius:99,marginBottom:8,
              ...frostedPill(tone.glow,true,12),color:tone.hi,fontSize:18,fontWeight:900,letterSpacing:1.4,
            }}>
              <span style={{width:7,height:7,borderRadius:"50%",background:tone.hi}}/>
              {title}
            </div>}
            <div style={{fontSize:fit(heroCue.text,56,w-130),fontWeight:900,lineHeight:1.1,filter:"drop-shadow(0 5px 14px rgba(0,0,0,.92))"}}>
              <SmartText text={heroCue.text} t={t} at={heroCue.at} fill={GOLD_TEXT}/>
            </div>
            <div style={{marginTop:7,height:4,borderRadius:99,width:`${Math.round(enter(t,heroCue.at+.12,.5,EASE.out)*72)}%`,background:`linear-gradient(90deg,${tone.hi},${rgba(tone.glow,.15)})`,boxShadow:`0 0 12px ${tone.a}`}}/>
          </div>
        </div>}

        {/* 底排：中段悬浮磨砂胶囊 + 结论判定磨砂条横向并排舒展 */}
        <div style={{display:"flex",alignItems:"center",flexWrap:"wrap",gap:12}}>
          {midCues.map((cue,k)=>{
            const idx=k+1,p=localTimes[idx],soft=localSoft[idx],isCur=activeIdx===idx;
            const gl=k%2===0?iceGlow:tone.glow,col=k%2===0?C.iceHi:tone.hi;
            return <div key={idx} style={{
              display:"inline-flex",alignItems:"center",gap:10,padding:"11px 20px 11px 14px",borderRadius:999,
              ...frostedPill(gl,isCur,12),
              opacity:soft*(isCur?1:.84),
              transform:`translate3d(0,${(1-p)*14}px,0) scale(${mix(.86,isCur?1.04:1,p)})`,
            }}>
              <IconBadge glyph={cue.glyph||"pin"} size={20} color={col} glow={gl} active={isCur} t={t}/>
              <div style={{fontSize:fit(cue.text,30,340),fontWeight:900,filter:"drop-shadow(0 2px 6px rgba(0,0,0,.5))"}}>
                <SmartText text={cue.text} t={t} at={cue.at} fill={INK_TEXT}/>
              </div>
            </div>;
          })}
          {finalCue&&<div style={{
            position:"relative",display:"inline-flex",alignItems:"center",gap:12,padding:"12px 24px",borderRadius:20,overflow:"hidden",
            background:finalNeg?"linear-gradient(140deg,rgba(136,40,60,.64),rgba(34,14,20,.72))":`linear-gradient(140deg,${rgba(tone.glow,.42)},rgba(28,22,16,.62) 60%,rgba(14,12,10,.74) 100%)`,
            backdropFilter:"blur(16px) saturate(148%)",
            WebkitBackdropFilter:"blur(16px) saturate(148%)",
            border:`1.5px solid ${finalNeg?C.wine:rgba(tone.glow,.62)}`,
            boxShadow:`0 16px 32px -10px rgba(0,0,0,.64),0 0 24px ${rgba(finalNeg?[217,120,140]:tone.glow,.28)},inset 0 1.5px 0 rgba(255,252,245,.42)`,
            opacity:finalSoft,
            transform:`translate3d(0,${(1-finalP)*16}px,0) scale(${mix(.9,1,finalP)})`,
          }}>
            <Mark t={t} at={finalCue.at+.08} ok={!finalNeg} size={34}/>
            <div style={{fontSize:fit(finalCue.text,38,400),fontWeight:900,lineHeight:1.15,filter:"drop-shadow(0 4px 10px rgba(0,0,0,.55))"}}>
              <SmartText text={finalCue.text} t={t} at={finalCue.at} fill={finalNeg?INK_TEXT:GOLD_TEXT}/>
            </div>
            <SweepBeam t={t} at={finalCue.at+.14} tone={tone} radius={20}/>
          </div>}
        </div>
      </div></ToneCtx.Provider>;
    }

    return <ToneCtx.Provider value={tone}><div style={{
      ...outer,
      display:"flex",flexDirection:"column",justifyContent:"center",alignItems:align,gap:16,
    }}>
      {/* 1. 顶部磨砂眉标 */}
      {title&&<div style={{
        display:"inline-flex",alignItems:"center",gap:10,padding:"6px 16px",borderRadius:99,
        ...frostedPill(tone.glow,true,12),color:tone.hi,fontSize:20,fontWeight:900,letterSpacing:1.5,
        opacity:incoming,
      }}>
        <span style={{width:8,height:8,borderRadius:"50%",background:tone.hi,boxShadow:`0 0 10px ${tone.a}`}}/>
        {title}
      </div>}

      {/* 2. 主视觉锚点：动态矢量信息图圆井 + 无框大字/计数 */}
      {heroCue&&<div style={{
        display:"flex",alignItems:"center",gap:18,flexDirection:isRightSide?"row-reverse":"row",width:"100%",
        opacity:heroSoft,transform:`translate3d(${(1-heroP)*slideDir*26}px,0,0)`,
      }}>
        <div style={{
          width:104,height:104,borderRadius:26,flexShrink:0,display:"grid",placeItems:"center",padding:12,boxSizing:"border-box",
          background:`linear-gradient(142deg,${tone.card[0]},rgba(16,13,10,.58))`,
          backdropFilter:"blur(16px) saturate(148%)",
          WebkitBackdropFilter:"blur(16px) saturate(148%)",
          border:`1.5px solid ${rgba(tone.glow,.52)}`,
          boxShadow:`0 18px 36px -10px rgba(0,0,0,.62),0 0 28px ${rgba(tone.glow,.25)},inset 0 1.5px 0 rgba(255,252,245,.42)`,
        }}>
          <VizArt kind={vizKind} t={t} at={heroCue.at} w={76} h={76} ratio={numberOf(heroCue.text)?.ratio} glyph={heroCue.glyph||"doc"}/>
        </div>
        <div style={{flex:1,textAlign:isRightSide?"right":"left"}}>
          <div style={{
            fontSize:fit(heroCue.text,58,w-132),fontWeight:900,lineHeight:1.12,
            filter:"drop-shadow(0 5px 14px rgba(0,0,0,.92))",
          }}>
            <SmartText text={heroCue.text} t={t} at={heroCue.at} fill={GOLD_TEXT}/>
          </div>
          <div style={{
            marginTop:8,height:5,borderRadius:99,marginLeft:isRightSide?"auto":0,
            width:`${Math.round(enter(t,heroCue.at+.12,.5,EASE.out)*88)}%`,
            background:`linear-gradient(90deg,${tone.hi},${rgba(tone.glow,.2)})`,
            boxShadow:`0 0 12px ${tone.a}`,
          }}/>
        </div>
      </div>}

      {/* 3. 中段悬浮磨砂标签胶囊（随中间台词逐个弹出） */}
      {midCues.length>0&&<div style={{display:"flex",flexWrap:"wrap",gap:10,justifyContent:isRightSide?"flex-end":"flex-start",width:"100%"}}>
        {midCues.map((cue,k)=>{
          const idx=k+1,p=localTimes[idx],soft=localSoft[idx],isCur=activeIdx===idx;
          const gl=k%2===0?iceGlow:tone.glow,col=k%2===0?C.iceHi:tone.hi;
          return <div key={idx} style={{
            display:"inline-flex",alignItems:"center",gap:10,padding:"9px 18px 9px 12px",borderRadius:999,
            ...frostedPill(gl,isCur,12),
            opacity:soft*(isCur?1:.84),
            transform:`translate3d(0,${(1-p)*16}px,0) scale(${mix(.84,isCur?1.04:1,p)})`,
          }}>
            <IconBadge glyph={cue.glyph||"pin"} size={18} color={col} glow={gl} active={isCur} t={t}/>
            <div style={{fontSize:fit(cue.text,28,w-96),fontWeight:900,filter:"drop-shadow(0 2px 6px rgba(0,0,0,.5))"}}>
              <SmartText text={cue.text} t={t} at={cue.at} fill={INK_TEXT}/>
            </div>
          </div>;
        })}
      </div>}

      {/* 4. 动态连接指示 + 收束判定磨砂玻璃结论条 */}
      {finalCue&&<div style={{width:"100%",display:"flex",flexDirection:"column",alignItems:align,gap:8}}>
        <div style={{
          width:4,height:Math.round(24*lineDraw),borderRadius:99,
          marginLeft:isRightSide?0:48,marginRight:isRightSide?48:0,
          background:`linear-gradient(180deg,${rgba(tone.glow,.3)},${finalNeg?C.wine:tone.hi})`,
          boxShadow:`0 0 10px ${finalNeg?C.wine:tone.a}`,opacity:lineDraw,
        }}/>
        <div style={{
          position:"relative",width:"auto",minWidth:Math.min(w,260),maxWidth:"100%",borderRadius:22,padding:"15px 26px",boxSizing:"border-box",overflow:"hidden",
          display:"inline-flex",alignItems:"center",gap:14,flexDirection:isRightSide?"row-reverse":"row",
          background:finalNeg
            ?"linear-gradient(140deg,rgba(136,40,60,.62),rgba(34,14,20,.68))"
            :`linear-gradient(140deg,${rgba(tone.glow,.40)},rgba(28,22,16,.62) 60%,rgba(14,12,10,.74) 100%)`,
          backdropFilter:"blur(16px) saturate(148%)",
          WebkitBackdropFilter:"blur(16px) saturate(148%)",
          border:`1.5px solid ${finalNeg?C.wine:rgba(tone.glow,.62)}`,
          boxShadow:`0 18px 36px -10px rgba(0,0,0,.64),0 0 28px ${rgba(finalNeg?[217,120,140]:tone.glow,.28)},inset 0 1.5px 0 rgba(255,252,245,.42)`,
          opacity:finalSoft,
          transform:`translate3d(0,${(1-finalP)*20}px,0) scale(${mix(.9,1,finalP)})`,
        }}>
          <Mark t={t} at={finalCue.at+.08} ok={!finalNeg} size={38}/>
          <div style={{fontSize:fit(finalCue.text,40,w-116),fontWeight:900,lineHeight:1.15,filter:"drop-shadow(0 4px 10px rgba(0,0,0,.55))"}}>
            <SmartText text={finalCue.text} t={t} at={finalCue.at} fill={finalNeg?INK_TEXT:GOLD_TEXT}/>
          </div>
          <SweepBeam t={t} at={finalCue.at+.14} tone={tone} radius={22}/>
        </div>
      </div>}
    </div></ToneCtx.Provider>;
  }

  // =========================================================================
  // 中量级样式 H：ledger（磨砂玻璃动态能量柱分账 / 数值直观差距对比）
  // =========================================================================
  if(visual==="ledger"){
    const innerW=w-52;
    const nums=cues.map(c=>{
      const n=numberOf(c.text);
      if(n)return n.value;
      const cn=c.text.match(/[一二两三四五六七八九十]/);
      const map:Record<string,number>={一:1,二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10};
      return cn?map[cn[0]]:undefined;
    });
    const maxVal=Math.max(...nums.filter((v):v is number=>!!v),1);
    return <ToneCtx.Provider value={tone}><div style={{...outer,display:"flex",alignItems:"center"}}>
      <CardShell tone={tone} t={t} start={start} radius={26} autoHeight padding="24px 26px 26px">
        <CardHeader title={title} tone={tone} t={t} start={start} maxWidth={innerW}/>
        <div style={{display:"flex",flexDirection:"column",gap:20,marginTop:10}}>
          {cues.map((cue,i)=>{
            const p=localTimes[i],soft=localSoft[i];
            const barP=enter(t,cue.at+.1,.72,EASE.out);
            const isCur=activeIdx===i;
            const col=i===0?tone.hi:C.iceHi;
            const gl=i===0?tone.glow:iceGlow;
            const ratio=nums[i]?Math.max(.28,Math.min(1,nums[i]!/maxVal)):(i===0?.92:.52);
            const pct=Math.round(ratio*barP*100);
            return <div key={i} style={{
              padding:"16px 18px",borderRadius:18,
              background:isCur?`linear-gradient(135deg,${rgba(gl,.24)},rgba(255,255,255,.06))`:"rgba(255,255,255,.05)",
              border:`1px solid ${rgba(gl,isCur?.5:.18)}`,
              boxShadow:isCur?`inset 0 1px 0 rgba(255,252,245,.28)`:undefined,
              opacity:soft*(isCur?1:.8),
              transform:`translate3d(${(1-p)*slideDir*20}px,0,0)`,
            }}>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,marginBottom:12}}>
                <div style={{display:"flex",alignItems:"center",gap:12}}>
                  <IconBadge glyph={cue.glyph} size={22} color={col} glow={gl} active={isCur} t={t}/>
                  <div style={{fontSize:fit(cue.text,38,innerW-116),fontWeight:900,lineHeight:1.12}}>
                    <SmartText text={cue.text} t={t} at={cue.at} fill={i===0?GOLD_TEXT:INK_TEXT}/>
                  </div>
                </div>
                {cue.label&&<div style={{fontSize:18,fontWeight:800,padding:"4px 12px",borderRadius:99,background:rgba(gl,.24),color:col,flexShrink:0}}>{cue.label}</div>}
              </div>
              <div style={{position:"relative",height:16,borderRadius:99,background:"rgba(255,255,255,.10)",overflow:"hidden"}}>
                <div style={{
                  width:`${pct}%`,height:"100%",borderRadius:99,position:"relative",
                  background:`linear-gradient(90deg,${rgba(gl,.5)},${col})`,
                  boxShadow:`0 0 18px ${rgba(gl,.65)}`,
                }}>
                  <div style={{position:"absolute",right:3,top:3,bottom:3,width:10,borderRadius:99,background:"#fff",opacity:.85}}/>
                </div>
              </div>
            </div>;
          })}
        </div>
      </CardShell>
    </div></ToneCtx.Provider>;
  }

  // =========================================================================
  // 中量级样式 I：parallel + anchor="split"（左右夹击双侧磨砂玻璃构图）
  // =========================================================================
  if(visual==="parallel"&&anchor==="split"&&boxes.length>=2){
    const [leftBox,rightBox]=boxes;
    return <ToneCtx.Provider value={tone}>
      {cues.slice(0,2).map((cue,i)=>{
        const b=i===0?leftBox:rightBox;
        const p=localTimes[i],soft=localSoft[i];
        const sideVis=soft*leaving;
        if(sideVis<=.001)return null;
        const isCur=activeIdx===i;
        const col=i===0?C.iceHi:tone.hi;
        const gl=i===0?iceGlow:tone.glow;
        const fill=i===0?"linear-gradient(180deg,#FFFFFF 0%,#DCEAFF 48%,#9CC4F0 100%)":GOLD_TEXT;
        const barW=mix(26,100,enter(t,cue.at+.15,.7,EASE.out));
        const dx=(1-p)*(i===0?-38:38);
        return <div key={i} style={{
          position:"absolute",left:b[0],top:b[1],width:b[2],height:b[3],
          display:"flex",alignItems:"center",
          opacity:sideVis*(isCur?1:.84),
          transform:`translate3d(${dx}px,${exitDy+floatY+(isCur?-6:0)}px,0) scale(${mix(.92,isCur?1.025:1,p)*mix(.97,1,leaving)})`,
          fontWeight:800,
        }}>
          <CardShell tone={tone} t={t} start={cue.at} radius={26} autoHeight padding="24px 26px 26px" style={{
            background:`linear-gradient(142deg,${rgba(gl,isCur?.34:.18)} 0%,rgba(24,20,16,.54) 56%,rgba(12,10,8,.68) 100%)`,
            border:`1.5px solid ${rgba(gl,isCur?.64:.30)}`,
          }}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:20}}>
              <div style={{display:"inline-flex",alignItems:"center",gap:8,padding:"5px 14px",borderRadius:99,background:rgba(gl,.24),color:col,fontSize:18,fontWeight:900,letterSpacing:1.2,border:`1px solid ${rgba(gl,.4)}`}}>
                {cue.label||(i===0?"路径 01":"路径 02")}
              </div>
              <IconBadge glyph={cue.glyph} size={30} color={col} glow={gl} active={isCur} t={t}/>
            </div>
            {title&&i===0&&<div style={{fontSize:22,fontWeight:800,color:rgba(gl,.92),marginBottom:8,letterSpacing:1}}>{title}</div>}
            <div style={{
              marginTop:4,marginBottom:24,
              fontSize:fit(cue.text,62,b[2]-52),fontWeight:900,lineHeight:1.15,
              filter:"drop-shadow(0 8px 18px rgba(0,0,0,.55))",
            }}>
              <SmartText text={cue.text} t={t} at={cue.at} fill={fill}/>
            </div>
            <div style={{height:6,borderRadius:99,background:"rgba(255,255,255,.10)",overflow:"hidden"}}>
              <div style={{width:`${barW}%`,height:"100%",borderRadius:99,background:`linear-gradient(90deg,${rgba(gl,.45)},${col})`,boxShadow:`0 0 14px ${col}`}}/>
            </div>
          </CardShell>
        </div>;
      })}
    </ToneCtx.Provider>;
  }

  // 1. 手机/App 交互界面图解
  if(visual==="device"){
    const scrollAt=cues[1]?.at??start+1.4;
    const scroll=SMOOTH((t-scrollAt)/.78);
    const phoneW=Math.min(204,Math.round(w*.37));
    const phoneH=Math.min(h-16,Math.round(phoneW*1.82));
    const phoneTop=Math.max(8,Math.round((h-phoneH)/2));
    const panelLeft=phoneW+24;
    const panelW=w-panelLeft;
    const tilt=mix(-8,-2.5,incoming)+Math.sin((t-start)*1.2)*.6;
    return <ToneCtx.Provider value={tone}><div style={outer}>
      <div style={{
        position:"absolute",left:4,top:phoneTop,width:phoneW,height:phoneH,borderRadius:30,padding:8,boxSizing:"border-box",
        background:"linear-gradient(155deg,#4d463c 0%,#1f1c18 40%,#0e0c0a 100%)",
        border:`1.5px solid ${rgba(tone.glow,.5)}`,
        boxShadow:`0 28px 56px -14px rgba(0,0,0,.78),0 0 36px ${rgba(tone.glow,.22)},inset 0 1px 0 rgba(255,255,255,.35)`,
        transform:`translate3d(0,${(1-incoming)*26}px,0) rotate(${tilt}deg)`,
      }}>
        <div style={{position:"absolute",top:14,left:"50%",transform:"translateX(-50%)",width:52,height:11,borderRadius:99,background:"#0a0908",zIndex:5,boxShadow:"0 1px 2px rgba(255,255,255,.12)"}}/>
        <div style={{position:"relative",height:"100%",borderRadius:22,overflow:"hidden",background:"linear-gradient(180deg,#1a1714 0%,#12100d 100%)",padding:"30px 10px 12px",boxSizing:"border-box"}}>
          <div style={{display:"flex",alignItems:"center",gap:7,height:24,padding:"0 9px",borderRadius:99,background:"rgba(255,255,255,.09)",border:"1px solid rgba(255,255,255,.1)",marginBottom:10}}>
            <GlyphIcon name="search" size={12} color={tone.hi}/>
            <div style={{width:"58%",height:5,borderRadius:99,background:"rgba(255,255,255,.35)"}}/>
            <div style={{marginLeft:"auto",width:16,height:5,borderRadius:99,background:tone.a}}/>
          </div>
          <div style={{transform:`translate3d(0,${scroll*-66}px,0)`}}>
            {image&&<div style={{position:"relative",width:"100%",height:92,borderRadius:12,overflow:"hidden",marginBottom:10,boxShadow:"0 8px 18px rgba(0,0,0,.45)"}}>
              <Img src={image} style={{width:"100%",height:"100%",objectFit:"cover",transform:`scale(${mix(1.02,1.12,SMOOTH((t-start)/Math.max(1,end-start)))})`}}/>
              <div style={{position:"absolute",inset:0,background:"linear-gradient(180deg,transparent 40%,rgba(12,10,8,.72))"}}/>
              <div style={{position:"absolute",left:7,top:7,padding:"2px 7px",borderRadius:99,background:rgba(tone.glow,.85),color:"#1a140c",fontSize:9,fontWeight:900}}>优选新盘</div>
              <div style={{position:"absolute",left:8,bottom:7,right:8,display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                <div style={{width:52,height:5,borderRadius:99,background:"rgba(255,255,255,.85)"}}/>
                <div style={{width:26,height:7,borderRadius:99,background:tone.hi}}/>
              </div>
            </div>}
            {[0,1,2,3].map(i=>{
              const hi=i===1&&scroll>.45;
              return <div key={i} style={{
                display:"flex",gap:8,alignItems:"center",height:44,padding:"6px 7px",marginBottom:7,borderRadius:10,boxSizing:"border-box",
                background:hi?`linear-gradient(120deg,${rgba(tone.glow,.28)},rgba(255,255,255,.06))`:"rgba(255,255,255,.045)",
                border:`1px solid ${hi?rgba(tone.glow,.65):"rgba(255,255,255,.07)"}`,
                boxShadow:hi?`0 0 16px ${rgba(tone.glow,.28)}`:undefined,
              }}>
                <div style={{width:36,height:30,borderRadius:7,flexShrink:0,background:i===1?`linear-gradient(135deg,${tone.hi},${tone.deep})`:i===0?"linear-gradient(135deg,#6f9fd6,#314b70)":"linear-gradient(135deg,#5ba89b,#29554e)"}}/>
                <div style={{flex:1,display:"flex",flexDirection:"column",gap:5}}>
                  <div style={{width:i%2?"78%":"64%",height:5,borderRadius:99,background:hi?"#fff":"rgba(255,255,255,.55)"}}/>
                  <div style={{display:"flex",gap:4,alignItems:"center"}}>
                    <div style={{width:22,height:4,borderRadius:99,background:rgba(tone.glow,.6)}}/>
                    <div style={{width:30,height:4,borderRadius:99,background:"rgba(255,255,255,.22)"}}/>
                  </div>
                </div>
              </div>;
            })}
          </div>
          <div style={{position:"absolute",inset:0,background:"linear-gradient(122deg,rgba(255,255,255,.11) 0%,transparent 36%,transparent 72%,rgba(255,255,255,.04) 100%)",pointerEvents:"none"}}/>
          <SweepBeam t={t} at={scrollAt+.05} tone={tone} radius={22}/>
        </div>
      </div>

      <div style={{position:"absolute",left:panelLeft,top:0,width:panelW,height:h,display:"flex",alignItems:"center"}}>
        <CardShell tone={tone} t={t} start={start} radius={22} autoHeight padding="22px 22px">
          <CardHeader title={title} tone={tone} t={t} start={start} maxWidth={panelW-44} compact/>
          <div style={{display:"flex",flexDirection:"column",gap:14,marginTop:8}}>
            {cues.map((cue,i)=>{
              const p=localTimes[i],soft=localSoft[i];
              const isActive=i===activeIdx;
              const col=i===0?tone.hi:C.iceHi;
              const gl=i===0?tone.glow:iceGlow;
              return <div key={i} style={{
                display:"flex",alignItems:"center",gap:14,padding:"13px 14px",borderRadius:16,
                background:isActive?`linear-gradient(135deg,${rgba(gl,.24)},rgba(255,255,255,.06))`:"rgba(255,255,255,.05)",
                border:`1px solid ${rgba(gl,isActive?.48:.16)}`,
                opacity:soft*(isActive?1:.76),
                transform:`translate3d(${(1-p)*18}px,0,0) scale(${isActive?1.02:1})`,
              }}>
                <IconBadge glyph={cue.glyph} size={24} color={col} glow={gl} active={isActive} t={t}/>
                <div style={{fontSize:fit(cue.text,38,panelW-130),fontWeight:900,lineHeight:1.15,filter:"drop-shadow(0 4px 10px rgba(0,0,0,.45))"}}>
                  <SmartText text={cue.text} t={t} at={cue.at} fill={isActive?(i===0?tone.text:INK_TEXT):INK_TEXT}/>
                </div>
              </div>;
            })}
          </div>
        </CardShell>
      </div>
    </div></ToneCtx.Provider>;
  }

  // 2. 双源汇合结论图
  if(visual==="merge"&&cues.length===3){
    const draw=enter(t,cues[2].at,.55,EASE.out);
    const concludePop=localTimes[2];
    const innerW=w-52;
    const colW=Math.floor((innerW-20)/2);
    const leftCx=26+colW/2,rightCx=26+colW+20+colW/2,midCx=w/2;
    const branchTop=title?76:26;
    const branchH=124;
    const svgTop=branchTop+branchH;
    const svgH=62;
    const bottomTop=svgTop+svgH;
    const bottomH=Math.max(96,h-bottomTop-24);
    const flowPhase=((t-cues[2].at)*1.25)%1;

    return <ToneCtx.Provider value={tone}><div style={outer}>
      <CardShell tone={tone} t={t} start={start} radius={26} padding="24px 26px">
        <CardHeader title={title} tone={tone} t={t} start={start} maxWidth={innerW}/>
        {cues.slice(0,2).map((cue,i)=>{
          const p=localTimes[i],soft=localSoft[i];
          const isCur=activeIdx===i;
          const col=i===0?tone.hi:C.iceHi;
          const gl=i===0?tone.glow:iceGlow;
          const cx=i===0?0:colW+20;
          return <div key={i} style={{
            position:"absolute",left:cx,top:branchTop-24,width:colW,height:branchH,borderRadius:18,padding:"14px 16px",boxSizing:"border-box",
            display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:10,
            background:`linear-gradient(150deg,${rgba(gl,isCur?.28:.16)},rgba(255,255,255,.05))`,
            border:`1px solid ${rgba(gl,isCur?.52:.24)}`,
            boxShadow:isCur?`0 14px 30px -10px rgba(0,0,0,.55),0 0 24px ${rgba(gl,.22)},inset 0 1px 0 rgba(255,252,245,.28)`:"0 10px 22px -10px rgba(0,0,0,.42)",
            opacity:soft*(activeIdx===2?.84:1),
            transform:`translate3d(0,${(1-p)*22+(isCur?-3:0)}px,0) scale(${mix(.92,isCur?1.02:1,p)})`,
          }}>
            <IconBadge glyph={cue.glyph} size={26} color={col} glow={gl} active={isCur||activeIdx===2} t={t}/>
            <div style={{fontSize:fit(cue.text,34,colW-28),fontWeight:900,lineHeight:1.15,textAlign:"center"}}>
              <SmartText text={cue.text} t={t} at={cue.at} fill={INK_TEXT}/>
            </div>
          </div>;
        })}

        <svg width={innerW} height={h-48} style={{position:"absolute",left:0,top:0,pointerEvents:"none",overflow:"visible"}}>
          {[leftCx-26,rightCx-26].map((bx,i)=>{
            const col=i===0?tone.hi:C.ice;
            const y0=svgTop-22,yMid=svgTop-24+svgH*.52,yEnd=bottomTop-26;
            const mCx=midCx-26;
            const d=`M ${bx} ${y0} C ${bx} ${yMid} ${mCx} ${yMid-10} ${mCx} ${yEnd}`;
            const u=flowPhase<0?0:flowPhase;
            const px=Math.pow(1-u,3)*bx+3*Math.pow(1-u,2)*u*bx+3*(1-u)*u*u*mCx+u*u*u*mCx;
            const py=Math.pow(1-u,3)*y0+3*Math.pow(1-u,2)*u*yMid+3*(1-u)*u*u*(yMid-10)+u*u*u*yEnd;
            return <g key={i} opacity={draw}>
              <path d={d} fill="none" stroke={rgba(i===0?tone.glow:iceGlow,.25)} strokeWidth={6} strokeLinecap="round" pathLength={1} strokeDasharray={`${draw} 1`}/>
              <path d={d} fill="none" stroke={col} strokeWidth={2.6} strokeLinecap="round" pathLength={1} strokeDasharray={`${draw} 1`}/>
              {draw>.85&&<circle cx={px} cy={py} r={4.5} fill="#fff" style={{filter:`drop-shadow(0 0 8px ${col})`}}/>}
            </g>;
          })}
          {draw>.5&&<g opacity={draw}>
            <circle cx={midCx-26} cy={bottomTop-26} r={8+Math.sin((t-cues[2].at)*5)*2} fill={rgba(tone.glow,.35)}/>
            <circle cx={midCx-26} cy={bottomTop-26} r={4.5} fill={tone.hi}/>
          </g>}
        </svg>

        <div style={{
          position:"absolute",left:0,right:0,top:bottomTop-24,height:bottomH,borderRadius:20,overflow:"hidden",
          display:"flex",alignItems:"center",justifyContent:"center",gap:18,padding:"0 22px",boxSizing:"border-box",
          background:`linear-gradient(135deg,${rgba(tone.glow,.36)} 0%,rgba(44,34,20,.64) 55%,rgba(22,18,12,.76) 100%)`,
          border:`1.5px solid ${rgba(tone.glow,.68)}`,
          boxShadow:`0 18px 40px -12px rgba(0,0,0,.68),0 0 34px ${rgba(tone.glow,.3)},inset 0 1px 0 ${rgba([255,248,225],.55)}`,
          opacity:draw,
          transform:`translate3d(0,${(1-concludePop)*22}px,0) scale(${mix(.9,1,concludePop)})`,
        }}>
          <IconBadge glyph={cues[2].glyph} size={32} color={tone.hi} glow={tone.glow} active t={t}/>
          <div style={{fontSize:fit(cues[2].text,54,innerW-120),fontWeight:900,letterSpacing:1,lineHeight:1.1,filter:"drop-shadow(0 6px 16px rgba(0,0,0,.55))"}}>
            <SmartText text={cues[2].text} t={t} at={cues[2].at} fill={GOLD_TEXT}/>
          </div>
          <SweepBeam t={t} at={cues[2].at+.16} tone={tone} radius={20}/>
        </div>
      </CardShell>
    </div></ToneCtx.Provider>;
  }

  // 3. 单侧双栏磨砂玻璃卡片（parallel 非 split 时）
  if(visual==="parallel"){
    const innerW=w-52;
    const gap=22;
    const colW=Math.floor((innerW-gap)/2);
    const bodyTop=title?60:4;
    const cardH=Math.max(190,h-48-bodyTop-4);
    const vsReveal=cues[1]?enter(t,cues[1].at+.05,.45,EASE.back):0;

    return <ToneCtx.Provider value={tone}><div style={outer}>
      <CardShell tone={tone} t={t} start={start} radius={26} padding="24px 26px">
        <CardHeader title={title} tone={tone} t={t} start={start} maxWidth={innerW}/>
        {cues.slice(0,2).map((cue,i)=>{
          const p=localTimes[i],soft=localSoft[i];
          const isCur=activeIdx===i;
          const col=i===0?C.iceHi:tone.hi;
          const gl=i===0?iceGlow:tone.glow;
          const fill=i===0?"linear-gradient(180deg,#FFFFFF 0%,#DCEAFF 48%,#9CC4F0 100%)":tone.text;
          const barW=mix(26,100,enter(t,cue.at+.15,.7,EASE.out));
          return <div key={i} style={{
            position:"absolute",left:i*(colW+gap),top:bodyTop+(i===1?12:0),width:colW,height:cardH-12,borderRadius:20,
            padding:"20px 18px",boxSizing:"border-box",overflow:"hidden",
            display:"flex",flexDirection:"column",justifyContent:"space-between",
            background:`linear-gradient(155deg,${rgba(gl,isCur?.28:.14)} 0%,rgba(255,255,255,.05) 65%,rgba(12,10,8,.34) 100%)`,
            border:`1px solid ${rgba(gl,isCur?.56:.24)}`,
            boxShadow:isCur?`0 18px 36px -12px rgba(0,0,0,.58),0 0 28px ${rgba(gl,.24)},inset 0 1px 0 rgba(255,252,245,.34)`:"0 10px 24px -10px rgba(0,0,0,.42)",
            opacity:soft*(isCur?1:.8),
            transform:`translate3d(0,${(1-p)*26+(isCur?-5:0)}px,0) scale(${mix(.92,isCur?1.025:1,p)})`,
          }}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>
              <IconBadge glyph={cue.glyph} size={28} color={col} glow={gl} active={isCur} t={t}/>
              <div style={{fontSize:14,fontWeight:800,padding:"4px 10px",borderRadius:99,background:rgba(gl,.24),color:col,border:`1px solid ${rgba(gl,.35)}`,letterSpacing:1}}>0{i+1}</div>
            </div>
            <div style={{fontSize:fit(cue.text,46,colW-36),fontWeight:900,lineHeight:1.18,filter:"drop-shadow(0 6px 14px rgba(0,0,0,.5))"}}>
              <SmartText text={cue.text} t={t} at={cue.at} fill={fill}/>
            </div>
            <div style={{height:5,borderRadius:99,background:"rgba(255,255,255,.10)",overflow:"hidden"}}>
              <div style={{width:`${barW}%`,height:"100%",borderRadius:99,background:`linear-gradient(90deg,${rgba(gl,.45)},${col})`,boxShadow:`0 0 12px ${col}`}}/>
            </div>
            <SweepBeam t={t} at={cue.at+.14} tone={tone} radius={20}/>
          </div>;
        })}
        {vsReveal>.01&&(()=>{
          const isCompare=/方式|两种|对比|分开|两笔|区别|差异/.test(`${title||""} ${cues.map(c=>c.text).join(" ")}`);
          return <div style={{
            position:"absolute",left:innerW/2-20,top:bodyTop+cardH/2-20,width:40,height:40,borderRadius:"50%",zIndex:4,
            display:"grid",placeItems:"center",
            background:`linear-gradient(145deg,${tone.hi},${tone.deep})`,
            color:"#1c150c",fontSize:isCompare?14:20,fontWeight:900,letterSpacing:.5,
            boxShadow:`0 8px 22px rgba(0,0,0,.65),0 0 24px ${rgba(tone.glow,.55)}`,
            opacity:vsReveal,transform:`scale(${mix(.4,1,vsReveal)})`,
          }}>{isCompare?"VS":"+"}</div>;
        })()}
      </CardShell>
    </div></ToneCtx.Provider>;
  }

  // 4. 递进步骤磨砂流程图（支持 1–4 步）
  if(visual==="flow"){
    const innerW=w-52;
    const topY=title?56:2;
    const count=Math.max(1,cues.length);
    const availH=h-48-topY;
    const rowGap=count>=4?10:14;
    const rowH=Math.min(92,Math.floor((availH-rowGap*(count-1))/count));
    const railX=22;
    let stepsDone=0;
    cues.forEach((c,i)=>{if(i>0)stepsDone+=SMOOTH((t-(c.at-.12))/.42);});
    const firstCy=topY+rowH/2;
    const stepSpan=rowH+rowGap;
    const maxRailH=Math.max(0,(count-1)*stepSpan);
    const activeRailH=count>1?Math.min(maxRailH,stepsDone*stepSpan):0;

    return <ToneCtx.Provider value={tone}><div style={outer}>
      <CardShell tone={tone} t={t} start={start} radius={26} padding="24px 26px">
        <CardHeader title={title} tone={tone} t={t} start={start} maxWidth={innerW}/>
        {count>1&&<>
          <div style={{position:"absolute",left:railX-2,top:firstCy,width:4,height:maxRailH,borderRadius:99,background:"rgba(255,255,255,.12)"}}/>
          <div style={{position:"absolute",left:railX-2,top:firstCy,width:4,height:activeRailH,borderRadius:99,background:`linear-gradient(180deg,${tone.hi},${C.iceHi} 55%,${tone.a})`,boxShadow:`0 0 14px ${rgba(tone.glow,.7)}`}}/>
        </>}
        {cues.map((cue,i)=>{
          const p=localTimes[i],soft=localSoft[i];
          const isLast=i===count-1;
          const isCur=activeIdx===i;
          const rowY=topY+i*stepSpan;
          const col=isLast?tone.hi:i===1?C.iceHi:tone.hi;
          const gl=i===1&&!isLast?iceGlow:tone.glow;
          const cardX=58,cardW=innerW-cardX;
          return <React.Fragment key={i}>
            <div style={{
              position:"absolute",left:railX-18,top:rowY+rowH/2-18,width:36,height:36,borderRadius:"50%",zIndex:3,
              display:"grid",placeItems:"center",fontSize:15,fontWeight:900,
              background:soft>.4?`linear-gradient(145deg,${col},${i===1&&!isLast?"#426ea0":tone.deep})`:"rgba(255,255,255,.14)",
              color:soft>.4?"#1a140d":"rgba(255,255,255,.45)",
              boxShadow:isCur?`0 0 0 5px ${rgba(gl,.24)},0 0 20px ${rgba(gl,.6)}`:undefined,
              opacity:Math.max(.25,soft),
              transform:`scale(${mix(.65,isCur?1.08:1,p)})`,
            }}>0{i+1}</div>

            <div style={{
              position:"absolute",left:cardX,top:rowY,width:cardW,height:rowH,borderRadius:18,padding:"0 18px",boxSizing:"border-box",overflow:"hidden",
              display:"flex",alignItems:"center",gap:16,
              background:isLast&&isCur
                ?`linear-gradient(135deg,${rgba(tone.glow,.34)},rgba(255,255,255,.06) 70%)`
                :isCur
                  ?`linear-gradient(135deg,${rgba(gl,.24)},rgba(255,255,255,.05) 75%)`
                  :"rgba(255,255,255,.05)",
              border:`1px solid ${rgba(gl,isCur?.56:.18)}`,
              boxShadow:isCur?`0 14px 28px -10px rgba(0,0,0,.55),0 0 22px ${rgba(gl,.22)},inset 0 1px 0 rgba(255,252,245,.28)`:undefined,
              opacity:soft*(isCur?1:.78),
              transform:`translate3d(${(1-p)*22+(isCur?4:0)}px,0,0)`,
            }}>
              <IconBadge glyph={cue.glyph} size={count>=4?20:24} color={col} glow={gl} active={isCur} t={t}/>
              <div style={{fontSize:fit(cue.text,count>=4?34:isLast?44:38,cardW-100),fontWeight:900,lineHeight:1.15,filter:"drop-shadow(0 4px 10px rgba(0,0,0,.45))"}}>
                <SmartText text={cue.text} t={t} at={cue.at} fill={isLast?GOLD_TEXT:INK_TEXT}/>
              </div>
              {isLast&&<SweepBeam t={t} at={cue.at+.14} tone={tone} radius={18}/>}
            </div>
          </React.Fragment>;
        })}
      </CardShell>
    </div></ToneCtx.Provider>;
  }

  // 5. B-roll 实拍上的磨砂玻璃轻浮标
  if(visual==="footage"){
    const firstAt=cues[0]?.at??start;
    const effStart=Math.max(start,firstAt-.28);
    const fIn=enter(t,effStart,.42,EASE.out);
    const fVis=fIn*leaving;
    if(fVis<=.001)return null;
    const innerW=w-48;
    const count=Math.max(1,cues.length);
    return <ToneCtx.Provider value={tone}><div style={{
      ...outer,
      opacity:fVis,
      display:"flex",alignItems:"flex-end",
      transform:`translate3d(0,${(1-fIn)*20+exitDy+floatY}px,0) scale(${mix(.95,1,fIn)*mix(.97,1,leaving)})`,
    }}>
      <CardShell tone={tone} t={t} start={effStart} radius={22} footage autoHeight padding="18px 22px 20px">
        <div style={{position:"absolute",left:-22,top:2,bottom:2,width:4,borderRadius:"0 4px 4px 0",background:`linear-gradient(180deg,${tone.hi},${tone.a},${rgba(tone.glow,.25)})`,boxShadow:`0 0 14px ${tone.a}`}}/>
        <CardHeader title={title} tone={tone} t={t} start={effStart} maxWidth={innerW} compact/>
        <div style={{display:"flex",flexDirection:"column"}}>
          {cues.map((cue,i)=>{
            const p=localTimes[i],soft=localSoft[i];
            if(i>0&&soft<=.01)return null;
            const isCur=activeIdx===i;
            const col=i===0?tone.hi:C.iceHi;
            const gl=i===0?tone.glow:iceGlow;
            const rowOpen=i===0?1:SMOOTH(soft);
            return <div key={i} style={{
              marginTop:i===0?0:Math.round(rowOpen*10),
              maxHeight:i===0?undefined:Math.round(rowOpen*86),
              overflow:"hidden",
            }}>
              <div style={{
                display:"flex",alignItems:"center",gap:14,padding:count===1?"12px 14px":"9px 12px",borderRadius:14,
                background:isCur?`linear-gradient(90deg,${rgba(gl,.24)},rgba(255,255,255,.05))`:"rgba(255,255,255,.04)",
                border:`1px solid ${rgba(gl,isCur?.46:.14)}`,
                opacity:soft*(isCur?1:.76),
                transform:`translate3d(${(1-p)*18}px,0,0)`,
              }}>
                <IconBadge glyph={cue.glyph} size={count===1?26:22} color={col} glow={gl} active={isCur} t={t}/>
                <div style={{fontSize:fit(cue.text,count===1?46:38,innerW-96),fontWeight:900,lineHeight:1.15,filter:"drop-shadow(0 4px 12px rgba(0,0,0,.6))"}}>
                  <SmartText text={cue.text} t={t} at={cue.at} fill={isCur?tone.text:INK_TEXT}/>
                </div>
              </div>
            </div>;
          })}
        </div>
      </CardShell>
    </div></ToneCtx.Provider>;
  }

  // 6. 观点金句磨砂卡（note）
  const mainCue=cues[0];
  const vizKind:Viz=GLYPH_VIZ[mainCue?.glyph||"doc"]||"donut";
  const vizSize=Math.min(138,Math.round(Math.min(h-90,w*.28)));
  const innerW=w-52;
  const textAreaW=innerW-vizSize-24;
  const mainAt=mainCue?.at??start+.1;
  const mainPop=localTimes[0]??incoming;

  return <ToneCtx.Provider value={tone}><div style={outer}>
    <CardShell tone={tone} t={t} start={start} radius={26} padding="26px 28px">
      <div style={{position:"absolute",left:-28,top:4,bottom:4,width:5,borderRadius:"0 6px 6px 0",background:`linear-gradient(180deg,${tone.hi},${tone.a},${rgba(tone.glow,.2)})`,boxShadow:`0 0 18px ${rgba(tone.glow,.7)}`}}/>
      <CardHeader title={title} tone={tone} t={t} start={start} maxWidth={innerW}/>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:20,height:h-(title?118:56)}}>
        <div style={{flex:1,display:"flex",flexDirection:"column",justifyContent:"center",gap:16}}>
          {cues.map((cue,i)=>{
            const p=localTimes[i],soft=localSoft[i];
            const isMain=i===0;
            return <div key={i} style={{
              display:"flex",alignItems:"center",gap:16,opacity:soft,
              transform:`translate3d(${(1-p)*18}px,0,0) scale(${mix(.94,1,p)})`,
              transformOrigin:"0 50%",
            }}>
              <IconBadge glyph={cue.glyph} size={isMain?30:24} color={isMain?tone.hi:C.iceHi} glow={isMain?tone.glow:iceGlow} active t={t}/>
              <div style={{fontSize:fit(cue.text,isMain?54:38,textAreaW-74),fontWeight:900,lineHeight:1.16,filter:"drop-shadow(0 8px 18px rgba(0,0,0,.55))"}}>
                <SmartText text={cue.text} t={t} at={cue.at} fill={isMain?GOLD_TEXT:INK_TEXT}/>
              </div>
            </div>;
          })}
          <div style={{height:4,width:"82%",borderRadius:99,background:"rgba(255,255,255,.10)",overflow:"hidden",marginTop:4}}>
            <div style={{width:`${mix(18,100,SMOOTH((t-mainAt)/Math.max(.8,end-mainAt-.3)))}%`,height:"100%",borderRadius:99,background:`linear-gradient(90deg,${rgba(tone.glow,.35)},${tone.hi})`,boxShadow:`0 0 12px ${tone.a}`}}/>
          </div>
        </div>
        <div style={{
          width:vizSize,height:vizSize,borderRadius:22,flexShrink:0,
          display:"grid",placeItems:"center",padding:16,boxSizing:"border-box",
          background:`radial-gradient(110% 100% at 30% 10%,${rgba(tone.glow,.24)},rgba(16,13,10,.64) 75%)`,
          border:`1px solid ${rgba(tone.glow,.32)}`,
          boxShadow:`inset 0 1px 0 rgba(255,252,245,.34),0 14px 28px -10px rgba(0,0,0,.55)`,
          opacity:enter(t,mainAt+.08,.45,EASE.out),
          transform:`scale(${mix(.84,1,mainPop)})`,
        }}>
          <VizArt kind={vizKind} t={t} at={mainAt} w={vizSize-32} h={vizSize-32} ratio={mainCue?numberOf(mainCue.text)?.ratio:undefined} glyph={mainCue?.glyph||"doc"}/>
        </div>
      </div>
    </CardShell>
  </div></ToneCtx.Provider>;
};

export function footageTransform(camera:FootageCamera|undefined,progress:number){
  const phase=SMOOTH(progress);
  const punch=1-Math.pow(1-Math.min(1,progress*3.2),3);
  if(camera==="pull"){
    const s=mix(1.22,1.04,phase)*mix(1.03,1,punch);
    const dy=mix(-2.0,1.0,phase);
    const rot=mix(.45,-.25,phase);
    return `translate3d(0%,${dy.toFixed(2)}%,0) scale(${s.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`;
  }
  if(camera==="track"){
    const dx=mix(-4.0,3.6,phase);
    const dy=mix(1.1,-1.0,phase);
    const s=mix(1.11,1.155,phase)*mix(1.025,1,punch);
    return `translate3d(${dx.toFixed(2)}%,${dy.toFixed(2)}%,0) scale(${s.toFixed(4)})`;
  }
  const dx=mix(2.0,-1.8,phase);
  const dy=mix(1.2,-1.6,phase);
  const s=mix(1.03,1.19,phase)*mix(1.03,1,punch);
  const rot=mix(-.35,.35,phase);
  return `translate3d(${dx.toFixed(2)}%,${dy.toFixed(2)}%,0) scale(${s.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`;
}
