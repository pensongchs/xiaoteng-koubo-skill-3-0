import React from "react";
import {interpolate} from "remotion";
import {C,CLAMP,EASE,SMOOTH,enter,mix} from "./design";
import {Glyph,MgDef,Viz,numberOf} from "./semantics";
import {TONES} from "./rules.mjs";
import type {Tone} from "./rules.mjs";
// 当前卡片色调：卡片外壳用 ToneCtx.Provider 包住内容，图形随色调换色（黑金/冰蓝/青绿/暖橙/淡紫）。
export const ToneCtx=React.createContext<Tone>(TONES.gold);
const useT=()=>React.useContext(ToneCtx);
// MG 元素库渲染：实心图形 + 渐变填充 + 光晕，不用装饰性细线。元素定义与自动匹配见 semantics.ts（MG_LIBRARY / mgPicks）。
const GLYPHS:Record<Glyph,string>={
  house:"M12 3 2 11h3v10h5v-6h4v6h5V11h3z",
  building:"M5 3h10v18H5zM7 6v2h2V6zm4 0v2h2V6zM7 10v2h2v-2zm4 0v2h2v-2zM7 14v2h2v-2zm4 0v2h2v-2zM16 9h4v12h-4z",
  metro:"M7 3h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3l2 3h-2.5l-2-3h-5l-2 3H5l2-3a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM6 7v4h12V7zM8 13.5a1.5 1.5 0 1 0 0 .01zM16 13.5a1.5 1.5 0 1 0 0 .01z",
  school:"M12 3 1 9l11 6 9-4.9V17h2V9zM5 13.2V17c0 1.7 3.1 3 7 3s7-1.3 7-3v-3.8l-7 3.8z",
  hospital:"M4 4h16v16H4zM10 7v3H7v4h3v3h4v-3h3v-4h-3V7z",
  bag:"M5 8h14l-1 13H6zM9 8a3 3 0 0 1 6 0h-2a1 1 0 0 0-2 0z",
  tree:"M12 2a6 6 0 0 1 5 9.3A5 5 0 0 1 13 19v3h-2v-3a5 5 0 0 1-4-7.7A6 6 0 0 1 12 2z",
  clock:"M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zM11 6v7l5 3 1-1.7-4-2.3V6z",
  up:"M3 17l6-6 4 4 5-5-2-2h6v6l-2-2-7 7-4-4-4.6 4.6z",
  down:"M3 7l1.4-1.4L9 10.2l4-4 7 7 2-2v6h-6l2-2-5-5-4 4z",
  doc:"M6 2h8l5 5v15H6zM8 11h8v2H8zM8 15h8v2H8z",
  family:"M8 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM16 5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM2 20c0-4 3-7 6-7s6 3 6 7zM14.5 20c0-2.5-.8-4.6-2-5.8.9-.8 2.1-1.2 3.5-1.2 2.8 0 4 2.6 4 7z",
  pin:"M12 2a7 7 0 0 1 7 7c0 5.2-7 13-7 13S5 14.2 5 9a7 7 0 0 1 7-7zM12 6.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  car:"M5 11l2-5h10l2 5h1v6h-2v2h-3v-2H9v2H6v-2H4v-6zM7.5 8 6.6 11h10.8l-.9-3zM7 13a1.3 1.3 0 1 0 0 .01zM17 13a1.3 1.3 0 1 0 0 .01z",
  key:"M8 4a5 5 0 0 1 4.9 6H22v4h-2v3h-3v-3h-4.1A5 5 0 1 1 8 4zM8 7.5a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z",
  shield:"M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5z",
  star:"M12 2l3 6.5 7 .8-5.2 4.8 1.5 7L12 17.6 5.7 21l1.5-7L2 9.3l7-.8z",
  sun:"M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM11 1h2v4h-2zM11 19h2v4h-2zM1 11h4v2H1zM19 11h4v2h-4z",
  compass:"M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zM16 8l-6 2-2 6 6-2z",
  elevator:"M5 2h14v20H5zM8 5v14h3V5zM13 5v14h3V5z",
  warning:"M12 2l11 19H1zM11 9v6h2V9zM11 17v2h2v-2z",
  calendar:"M4 5h16v16H4zM7 2h2v4H7zM15 2h2v4h-2zM6 10v9h12v-9z",
  area:"M3 3h6v12h12v6H3z",
  stairs:"M3 21v-4h4v-4h4V9h4V5h6v16z",
  bank:"M12 2l10 5v2H2V7zM4 10h3v8H4zM10.5 10h3v8h-3zM17 10h3v8h-3zM2 19h20v3H2z",
  receipt:"M5 2h14v20l-2.3-1.5L14.3 22 12 20.5 9.7 22 7.3 20.5 5 22zM8 7v2h8V7zM8 11v2h8v-2zM8 15v2h5v-2z",
  search:"M10 3a7 7 0 0 1 5.6 11.2l5.6 5.6-1.4 1.4-5.6-5.6A7 7 0 1 1 10 3zM10 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10z",
  stamp:"M9 2h6v6l-1 3h6v5H4v-5h6L9 8zM4 18h16v3H4z",
  flame:"M12 2s6 5 6 11a6 6 0 0 1-12 0c0-3 2-5 2-5s0 3 2 4c0-5 2-10 2-10z",
  leaf:"M20 4C9 4 4 9 4 16c0 1.5.3 2.7.7 4 1-3 3.5-7 8.3-9-3.5 2.5-5.6 5.5-6.6 9 7.6 1 13.6-4 13.6-16z",
  bed:"M2 18V6h2v7h7V8h7a4 4 0 0 1 4 4v6h-2v-2H4v2zM7 9a2 2 0 1 1 0 4 2 2 0 0 1 0-4z",
  hourglass:"M6 2h12v2l-5 8 5 8v2H6v-2l5-8-5-8z",
  podium:"M9 6h6v16H9zM2 12h6v10H2zM16 16h6v6h-6z",
  check:"M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zM10.6 13.6 7.7 10.7l-1.4 1.4 4.3 4.3 7.1-7.1-1.4-1.4z",
};
export const GlyphIcon:React.FC<{name:Glyph;size:number;color?:string;style?:React.CSSProperties}>=({name,size,color:c0,style})=>{const T=useT(),color=c0??T.a;return <svg width={size} height={size} viewBox="0 0 24 24" style={{flexShrink:0,filter:`drop-shadow(0 0 6px ${color}55)`,...style}}><path d={GLYPHS[name]} fill={color} fillRule="evenodd"/></svg>;};
const Defs=()=>{const T=useT();return <defs>
  <linearGradient id={`mgGold-${T.name}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={T.hi}/><stop offset="1" stopColor={T.deep}/></linearGradient>
  <radialGradient id={`mgGlow-${T.name}`}><stop offset="0" stopColor={T.hi} stopOpacity=".55"/><stop offset="1" stopColor={T.a} stopOpacity="0"/></radialGradient>
</defs>;};
const DIM="rgba(255,240,210,.13)";
// 信息图形：w×h 画布内的实心图形动画。
export const VizArt:React.FC<{kind:Viz;t:number;at:number;w:number;h:number;opts?:Record<string,unknown>;ratio?:number;glyph?:Glyph}>=({kind,t,at,w,h,opts={},ratio,glyph="house"})=>{const T=useT(),GOLD=`url(#mgGold-${T.name})`,GLOW=`url(#mgGlow-${T.name})`;
  const p=enter(t,at,.9,EASE.out),q=enter(t,at,1.2,EASE.move),loop=(t-at)%3/3,cx=w/2,cy=h/2,m=Math.min(w,h);
  const svg=(children:React.ReactNode)=> <svg width={w} height={h} style={{overflow:"visible"}}><Defs/>{children}</svg>;
  switch(kind){
    case "donut":case "gauge":{const r=m*.36,v=(ratio??.62)*q,semi=kind==="gauge",len=semi?.5:1;
      return svg(<g transform={`translate(${cx} ${semi?h*.72:cy})`}>
        <circle r={r} fill="none" stroke={DIM} strokeWidth={m*.16} pathLength={1} strokeDasharray={`${len} 1`} transform={`rotate(${semi?180:-90})`}/>
        <circle r={r} fill="none" stroke={GOLD} strokeWidth={m*.16} pathLength={1} strokeDasharray={`${v*len} 1`} transform={`rotate(${semi?180:-90})`} style={{filter:`drop-shadow(0 0 8px ${T.a}88)`}}/>
        {semi&&<circle cx={Math.cos(Math.PI*(1+v))*r} cy={Math.sin(Math.PI*(1+v))*r} r={m*.07} fill={C.iceHi}/>}
        {!semi&&<circle r={r*.55} fill={GLOW} opacity={p}/>}</g>);}
    case "bars":{const n=(opts.n as number)||4,bw=(w-(n-1)*m*.08)/n;
      return svg(Array.from({length:n},(_,i)=>{const hh=(.35+.6*((i*37%n)/(n-1||1)))*(h-6)*enter(t,at+i*.08,.7,EASE.back),last=i===n-1;return <rect key={i} x={i*(bw+m*.08)} y={h-hh} width={bw} height={hh} rx={bw*.22} fill={last?GOLD:DIM}/>;}));}
    case "area":{const dir=opts.dir||"up",ys=dir==="up"?[.8,.68,.72,.5,.52,.26,.14]:dir==="down"?[.18,.3,.26,.5,.48,.72,.84]:[.5,.28,.62,.36,.66,.3,.52];
      const pts=ys.map((y,i)=>`${i*w/(ys.length-1)} ${y*h}`),reveal=q*w;
      return svg(<g><clipPath id={`ar${at}`}><rect width={reveal} height={h}/></clipPath><path clipPath={`url(#ar${at})`} d={`M${pts.join(" L")} L${w} ${h} L0 ${h}Z`} fill={GOLD} opacity={.85}/>
        <circle cx={Math.min(reveal,w)} cy={ys[Math.min(ys.length-1,Math.round(q*(ys.length-1)))]*h} r={m*.06} fill={C.iceHi} style={{filter:`drop-shadow(0 0 8px ${C.ice})`}}/></g>);}
    case "grid":{const n=(opts.cells as number)||12,cols=n>10?4:5,rows=Math.ceil(n/cols),gw=w/cols,gh=h/rows,fill=Math.round(n*(ratio??.7)*q);
      return svg(Array.from({length:n},(_,i)=><rect key={i} x={(i%cols)*gw+2} y={Math.floor(i/cols)*gh+2} width={gw-4} height={gh-4} rx={4} fill={i<fill?GOLD:DIM}/>));}
    case "stars":{const n=5,s=w/n,k=4.5*q;return svg(Array.from({length:n},(_,i)=>{const f=Math.max(0,Math.min(1,k-i));return <g key={i} transform={`translate(${i*s} ${cy-s/2}) scale(${s/24*.9})`}><path d={GLYPHS.star} fill={DIM}/><clipPath id={`st${i}${at}`}><rect width={24*f} height={24}/></clipPath><path d={GLYPHS.star} fill={GOLD} clipPath={`url(#st${i}${at})`}/></g>;}));}
    case "floors":{const n=7,fh=h/n,car=SMOOTH((t-at-.3)/1.8)*(n-1);
      return svg(<g>{Array.from({length:n},(_,i)=>{const lit=car>=i-.3;return <rect key={i} x={w*.18} y={h-(i+1)*fh+2} width={w*.5} height={fh-4} rx={3} fill={lit?"rgba(247,227,181,.55)":DIM}/>;})}
        <rect x={w*.72} y={0} width={w*.18} height={h} rx={4} fill="rgba(156,196,240,.12)"/><rect x={w*.73} y={h-(car+1)*fh+3} width={w*.16} height={fh-6} rx={3} fill={GOLD} style={{filter:`drop-shadow(0 0 8px ${T.a})`}}/></g>);}
    case "plan":{const rooms=[[0,0,.58,.55],[.6,0,.4,.38],[.6,.4,.4,.6],[0,.57,.58,.43]],k=q*rooms.length;
      return svg(rooms.map(([x,y,rw,rh],i)=><rect key={i} x={x*w+2} y={y*h+2} width={rw*w-4} height={rh*h-4} rx={6} fill={i===0?GOLD:DIM} opacity={Math.max(0,Math.min(1,k-i))} transform={`translate(0 ${(1-Math.max(0,Math.min(1,k-i)))*8})`}/>));}
    case "compass":{const a=mix(-120,-35,q)+Math.sin(t*1.5)*3;return svg(<g transform={`translate(${cx} ${cy})`}><circle r={m*.44} fill={DIM}/><circle r={m*.3} fill={GLOW}/>
        <g transform={`rotate(${a})`}><path d={`M0 ${-m*.4} L${m*.09} 0 L0 ${m*.4} L${-m*.09} 0Z`} fill={DIM}/><path d={`M0 ${-m*.4} L${m*.09} 0 L${-m*.09} 0Z`} fill={GOLD}/></g><circle r={m*.05} fill={C.iceHi}/></g>);}
    case "sun":{const a=Math.PI*(1-q*.75),r=m*.42;return svg(<g><path d={`M${cx-r} ${h*.82} A${r} ${r} 0 0 1 ${cx+r} ${h*.82}Z`} fill={DIM}/><circle cx={cx+Math.cos(a)*r} cy={h*.82-Math.sin(a)*r} r={m*.13} fill={GOLD} style={{filter:`drop-shadow(0 0 12px ${T.hi})`}}/><rect x={cx-r} y={h*.82} width={r*2} height={h*.1} rx={3} fill="rgba(255,240,210,.22)"/></g>);}
    case "distance":{const x=mix(m*.12,w-m*.12,SMOOTH(((t-at)%3.2)/2.4));return svg(<g><rect x={0} y={cy-m*.06} width={w} height={m*.12} rx={m*.06} fill={DIM}/><rect x={0} y={cy-m*.06} width={x} height={m*.12} rx={m*.06} fill={GOLD}/>
        <circle cx={m*.12} cy={cy} r={m*.11} fill={T.hi}/><circle cx={w-m*.12} cy={cy} r={m*.11} fill={C.iceHi}/><circle cx={x} cy={cy} r={m*.08} fill="#fff" style={{filter:`drop-shadow(0 0 8px ${T.a})`}}/></g>);}
    case "radius":{const pts=[[.2,.25],[.78,.3],[.7,.78],[.25,.72],[.5,.12]];return svg(<g>{[.46,.32].map((r,i)=><circle key={i} cx={cx} cy={cy} r={m*r*mix(.5,1,q)} fill={i?"rgba(232,194,122,.18)":"rgba(232,194,122,.08)"}/>)}
        {[0,1].map(k=>{const s=((t-at+k*1.2)%2.4)/2.4;return <circle key={"p"+k} cx={cx} cy={cy} r={m*.12+s*m*.36} fill="rgba(247,227,181,.12)" opacity={1-s}/>;})}
        {pts.map(([x,y],i)=><circle key={i} cx={x*w} cy={y*h} r={m*.05*enter(t,at+.3+i*.1,.4,EASE.back)} fill={i%2?C.iceHi:T.hi}/>)}
        <g transform={`translate(${cx-m*.16} ${cy-m*.22}) scale(${m*.32/24})`}><path d={GLYPHS[opts.pin?"pin":glyph]} fill={GOLD} fillRule="evenodd"/></g></g>);}
    case "split":{const a=mix(.2,.45,q),b=mix(.2,.85,enter(t,at+.4,1,EASE.move));return svg(<g><rect x={w*.08} y={h*(1-a)} width={w*.34} height={h*a} rx={8} fill={DIM}/><rect x={w*.58} y={h*(1-b)} width={w*.34} height={h*b} rx={8} fill={GOLD}/>
        <circle cx={cx} cy={h*.32} r={m*.12} fill="rgba(20,16,12,.85)"/><circle cx={cx} cy={h*.32} r={m*.06} fill={C.iceHi}/></g>);}
    case "checklist":{const bad=!!opts.bad;return svg(<g>{[0,1,2].map(i=>{const e=enter(t,at+.15+i*.22,.5,EASE.back),y=i*h/3+h/6;return <g key={i} opacity={e} transform={`translate(${(1-e)*-12} 0)`}>
        <circle cx={m*.12} cy={y} r={m*.1} fill={bad&&i<2?C.wine:T.a}/><rect x={m*.3} y={y-m*.045} width={(w-m*.3)*(.9-i*.18)} height={m*.09} rx={m*.045} fill={DIM}/></g>;})}</g>);}
    case "steps":{const n=(opts.n as number)||5,gap=w/(n-1),pos=q*(n-1);return svg(<g><rect x={0} y={cy-m*.04} width={w} height={m*.08} rx={m*.04} fill={DIM}/><rect x={0} y={cy-m*.04} width={pos*gap} height={m*.08} rx={m*.04} fill={GOLD}/>
        {Array.from({length:n},(_,i)=><circle key={i} cx={i*gap} cy={cy} r={m*(pos>=i-.05?.1:.07)} fill={pos>=i-.05?T.hi:"rgba(255,240,210,.3)"}/>)}</g>);}
    case "stamp":{const s=interpolate(t,[at,at+.25,at+.45],[1.8,.92,1],{...CLAMP,easing:EASE.out}),o=enter(t,at,.2),ring=enter(t,at+.25,.7);
      return svg(<g transform={`translate(${cx} ${cy})`}><circle r={m*.46*ring} fill="rgba(217,120,140,.18)" opacity={1-ring*.6}/><g opacity={o} transform={`scale(${s})`}><circle r={m*.34} fill="rgba(217,120,140,.85)"/><g transform={`translate(${-m*.18} ${-m*.18}) scale(${m*.36/24})`}><path d={GLYPHS.doc} fill="#FBF6EC" fillRule="evenodd"/></g></g></g>);}
    case "meter":{const v=(opts.hot?.88:(ratio??.66))*q;return svg(<g><rect x={cx-m*.13} y={0} width={m*.26} height={h} rx={m*.13} fill={DIM}/><rect x={cx-m*.13} y={h*(1-v)} width={m*.26} height={h*v} rx={m*.13} fill={opts.hot?"url(#mgHot)":GOLD}/>
        <defs><linearGradient id="mgHot" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor={T.a}/><stop offset="1" stopColor={C.wine}/></linearGradient></defs></g>);}
    case "hourglass":{const s=loop,ww=m*.5;return svg(<g transform={`translate(${cx-ww/2} ${cy-m*.45})`}><path d={`M0 0H${ww}L${ww*.55} ${m*.45}L${ww} ${m*.9}H0L${ww*.45} ${m*.45}Z`} fill={DIM}/>
        <path d={`M${ww*(.5-.5*(1-s))} ${m*.45*s}H${ww*(.5+.5*(1-s))}L${ww*.5} ${m*.45}Z`} fill={GOLD}/><path d={`M${ww*(.5-.5*s)} ${m*.9-m*.4*s}H${ww*(.5+.5*s)}L${ww} ${m*.9}H0Z`} fill={GOLD}/></g>);}
    case "calendar":{const flip=Math.floor((t-at)*1.4)%12,f=((t-at)*1.4)%1;return svg(<g><rect x={w*.15} y={h*.1} width={w*.7} height={h*.8} rx={10} fill={DIM}/><rect x={w*.15} y={h*.1} width={w*.7} height={h*.22} rx={10} fill={GOLD}/>
        {Array.from({length:12},(_,i)=><rect key={i} x={w*.2+(i%4)*w*.155} y={h*.38+Math.floor(i/4)*h*.17} width={w*.12} height={h*.12} rx={3} fill={i<flip||(i===flip&&f>.5)?T.hi:"rgba(255,240,210,.18)"}/>)}</g>);}
    case "podium":{const hs=[.55,.85,.4];return svg(hs.map((v,i)=>{const e=enter(t,at+[.2,0,.35][i],.7,EASE.back);return <rect key={i} x={i*w/3+4} y={h*(1-v*e)} width={w/3-8} height={h*v*e} rx={6} fill={i===1?GOLD:DIM}/>;}));}
    case "key":{const a=interpolate(t,[at+.3,at+1.1],[-60,0],{...CLAMP,easing:EASE.back});return svg(<g transform={`translate(${cx} ${cy}) rotate(${a}) translate(${-m*.4} ${-m*.4}) scale(${m*.8/24})`}><path d={GLYPHS.key} fill={GOLD} fillRule="evenodd"/></g>);}
    default:{return svg(<g transform={`translate(${cx} ${cy})`}>{[0,1,2].map(k=>{const s=((t-at+k*.8)%2.4)/2.4;return <circle key={k} r={m*.16+s*m*.3} fill={`rgba(${T.glow.join(",")},.14)`} opacity={1-s}/>;})}<circle r={m*.24} fill={GLOW}/><g transform={`translate(${-m*.18} ${-m*.18}) scale(${m*.36/24})`}><path d={GLYPHS[glyph]} fill={GOLD} fillRule="evenodd"/></g></g>);}
  }
};
// 信息块：深色暖玻璃底（无描边线），左上实心徽标，主体为信息图形；数值从原文读取。
export const MgTile:React.FC<{def:MgDef;t:number;at:number;size:number;text?:string;style?:React.CSSProperties}>=({def,t,at,size,text,style})=>{const T=useT(),GOLD=`url(#mgGold-${T.name})`,GLOW=`url(#mgGlow-${T.name})`;
  const p=enter(t,at,.6,EASE.back),o=enter(t,at,.3),n=text?numberOf(text):undefined;
  const minutes=text?.match(/(\d+)\s*分钟/),ratio=n?.ratio??(minutes?Math.min(1,Number(minutes[1])/60):undefined);
  const pad=size*.11,badge=size*.24;
  return <div data-mg={def.id} style={{position:"relative",width:size,height:size,borderRadius:size*.16,background:"radial-gradient(120% 90% at 30% 0%,rgba(110,92,66,.92),rgba(40,33,26,.94) 60%,rgba(22,19,15,.95))",boxShadow:"0 18px 36px -12px rgba(0,0,0,.7),0 0 30px rgba(232,194,122,.10),inset 0 1px 0 rgba(255,240,210,.16)",opacity:o,transform:`translate3d(0,${(1-p)*24}px,0) scale(${mix(.8,1,p)})`,flexShrink:0,...style}}>
    <div style={{position:"absolute",left:pad*.8,top:pad*.8,width:badge,height:badge,borderRadius:badge/2,display:"grid",placeItems:"center",background:`linear-gradient(150deg,${T.hi},${T.a} 60%,${T.deep})`,boxShadow:"0 6px 14px rgba(0,0,0,.4)"}}><GlyphIcon name={def.glyph} size={badge*.6} color="#2A2117" style={{filter:"none"}}/></div>
    <div style={{position:"absolute",left:pad,right:pad,top:badge*.55+pad,bottom:pad*.8}}><VizArt kind={def.viz} t={t} at={at+.15} w={size-pad*2} h={size-badge*.55-pad*1.8} opts={def.opts} ratio={ratio} glyph={def.glyph}/></div>
  </div>;
};
// 对比天平（实心梁与托盘）：先偏向旧观点，后一项出现时平滑倒向新观点。
export const Balance:React.FC<{t:number;aAt:number;bAt:number;w:number}>=({t,aAt,bAt,w})=>{const T=useT(),GOLD=`url(#mgGold-${T.name})`,GLOW=`url(#mgGlow-${T.name})`;
  const p=enter(t,aAt,.5),tilt=mix(-9,11,SMOOTH((t-bAt)/.7)),h=w*.62,cx=w/2,beam=w*.44,r=(tilt*Math.PI)/180;
  const ends=[-1,1].map(s=>[cx+s*beam*Math.cos(r),h*.3+s*beam*Math.sin(r)]);
  return <svg width={w} height={h} style={{overflow:"visible",opacity:p}}><Defs/>
    <path d={`M${cx-6} ${h*.3}h12l6 ${h*.62}h-24z`} fill="rgba(255,240,210,.35)"/>
    <line x1={ends[0][0]} y1={ends[0][1]} x2={ends[1][0]} y2={ends[1][1]} stroke={GOLD} strokeWidth={7} strokeLinecap="round"/>
    <circle cx={cx} cy={h*.3} r={9} fill={T.hi}/>
    {ends.map(([x,y],i)=><path key={i} d={`M${x-w*.14} ${y+h*.16} Q${x} ${y+h*.34} ${x+w*.14} ${y+h*.16} Z`} fill={i?GOLD:"rgba(255,255,255,.14)"} style={i?{filter:`drop-shadow(0 0 10px ${T.a})`}:undefined}/>)}
  </svg>;
};
// 步骤节点（实心）：节点对齐各子项，随子项出场点亮，金色进度条平滑推进。
export const Steps:React.FC<{t:number;xs:number[];ats:number[];w:number}>=({t,xs,ats,w})=>{const T=useT(),GOLD=`url(#mgGold-${T.name})`,GLOW=`url(#mgGlow-${T.name})`;
  let pos=0;ats.forEach((a,i)=>{if(i>0)pos+=SMOOTH((t-a+.25)/.5);});
  const x0=xs[0],step=xs.length>1?xs[1]-xs[0]:0,o=enter(t,ats[0]-.1,.4);
  return <svg width={w} height={28} style={{overflow:"visible",opacity:o}}><Defs/>
    <rect x={x0} y={11} width={xs[xs.length-1]-x0} height={6} rx={3} fill={DIM}/>
    <rect x={x0} y={11} width={pos*step} height={6} rx={3} fill={GOLD} style={{filter:`drop-shadow(0 0 6px ${T.a})`}}/>
    {xs.map((x,i)=>{const on=enter(t,ats[i],.4,EASE.back);return <circle key={i} cx={x} cy={14} r={mix(7,12,on)} fill={on>.5?T.hi:"rgba(255,240,210,.3)"}/>;})}
  </svg>;
};
// 勾叉：肯定项金色勾，否定项酒红叉（实心圆底）。
export const Mark:React.FC<{t:number;at:number;ok:boolean;size:number}>=({t,at,ok,size})=>{const T=useT(),GOLD=`url(#mgGold-${T.name})`,GLOW=`url(#mgGlow-${T.name})`;
  const p=enter(t,at,.55,EASE.move),ring=enter(t,at,.4,EASE.back),c=ok?T.a:C.wine;
  return <svg width={size} height={size} viewBox="0 0 48 48" style={{flexShrink:0,overflow:"visible"}}>
    <circle cx={24} cy={24} r={22*ring} fill={c}/>
    {ok?<path d="M14 25 L21 32 L35 17" fill="none" stroke="#2A2117" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1-p}/>:<path d="M16 16 L32 32 M32 16 L16 32" fill="none" stroke="#FBF6EC" strokeWidth={5} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1-p}/>}
  </svg>;
};
