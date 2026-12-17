import type React from "react";
import {Easing,interpolate} from "remotion";
import {SMOOTH as SMOOTH_RULE,DUR as DUR_RULE,TONES,carouselIndexOf} from "./rules.mjs";
import type {Tone,ToneName} from "./rules.mjs";
export {TONES};
export type {Tone,ToneName};
// 口播包装统一设计系统：色板、字号、材质、缓动。所有组件只从这里取值，不写散值。
export const C={
  ink:"#F6F2EA",inkDim:"rgba(240,232,218,.62)",gold:"#E8C27A",goldHi:"#F7E3B5",goldDeep:"#A97F3E",
  ice:"#9CC4F0",iceHi:"#DCEAFF",wine:"#D9788C",bg:"#0E0C0A",paper:"#FBF6EC",paperInk:"#1C1813",
  char:"#17130F",charHi:"#2A241D",
};
export const GOLD_TEXT="linear-gradient(180deg,#FFF7E3 0%,#F4DDAA 42%,#DDB672 74%,#A98048 100%)";
export const INK_TEXT="linear-gradient(180deg,#FFFFFF 0%,#F7F2E9 55%,#DCCFB8 100%)";
// 质感底：暖黑炭灰 + 金色柔光；冰蓝只留极小面积点缀。颗粒为确定性 SVG 噪点。
export const TEXTURE_BG="radial-gradient(1000px 760px at 14% 8%,rgba(232,194,122,.2),transparent 62%),radial-gradient(900px 900px at 92% 90%,rgba(196,140,70,.14),transparent 60%),radial-gradient(380px 380px at 86% 16%,rgba(156,196,240,.05),transparent 70%),linear-gradient(165deg,#241E18 0%,#18140F 45%,#120F0C 75%,#0C0A08 100%)";
export const GRAIN=`url("data:image/svg+xml;utf8,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='260' height='260'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1 0 0 0 0 .94 0 0 0 0 .82 0 0 0 .9 -.25'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>")}")`;
// 细磨砂玻璃微颗粒：细高频确定性噪点，用于卡片表层蚀刻磨砂质感（极低开销，与单层 backdropFilter 叠加更有实体玻璃触感）。
export const FROST_GRAIN=`url("data:image/svg+xml;utf8,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='f'><feTurbulence type='fractalNoise' baseFrequency='1.35' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1 0 0 0 0 .98 0 0 0 0 .95 0 0 0 .45 -.12'/></filter><rect width='100%' height='100%' filter='url(#f)'/></svg>")}")`;
// 卡片材质：通透磨砂玻璃（单层 backdropFilter 硬件模糊 + 顶部/左侧冰晶高光折射边 + 深浮投影）、黑金磨砂、暖白纸。
export const SURFACE={
  glass:{background:"linear-gradient(142deg,rgba(62,56,48,.58) 0%,rgba(28,25,21,.50) 52%,rgba(16,14,12,.64) 100%)",backdropFilter:"blur(18px) saturate(148%)",WebkitBackdropFilter:"blur(18px) saturate(148%)",border:"1px solid rgba(255,248,236,.22)",boxShadow:"0 28px 56px -16px rgba(0,0,0,.62),0 10px 24px rgba(0,0,0,.32),inset 0 1.5px 0 rgba(255,252,244,.38),inset 1px 0 0 rgba(255,250,240,.16),inset 0 -1px 0 rgba(0,0,0,.28)"},
  gold:{background:"linear-gradient(142deg,rgba(88,72,46,.62) 0%,rgba(38,32,22,.54) 54%,rgba(18,15,11,.68) 100%)",backdropFilter:"blur(18px) saturate(150%)",WebkitBackdropFilter:"blur(18px) saturate(150%)",border:"1px solid rgba(247,227,181,.32)",boxShadow:"0 28px 56px -16px rgba(0,0,0,.64),0 0 36px rgba(232,194,122,.18),inset 0 1.5px 0 rgba(255,246,220,.44),inset 1px 0 0 rgba(255,240,205,.20),inset 0 -1px 0 rgba(0,0,0,.3)"},
  paper:{background:"linear-gradient(150deg,rgba(255,252,245,.92) 0%,rgba(243,235,220,.88) 60%,rgba(228,216,194,.92) 100%)",backdropFilter:"blur(14px) saturate(125%)",WebkitBackdropFilter:"blur(14px) saturate(125%)",border:"1px solid rgba(255,255,255,.78)",boxShadow:"0 26px 50px -16px rgba(0,0,0,.45),0 8px 18px rgba(0,0,0,.22),inset 0 1.5px 0 rgba(255,255,255,.88),inset 0 -2px 0 rgba(120,96,60,.14)"},
} as const;
export const R={card:26,chip:16,pill:999};
// 1080×1920 字号阶梯：展示 112/96/76，标题 80/68，卡片 54，标签 28，字幕 48。
export const T={display:(n:number)=>n<=4?112:n<=7?96:76,title:(n:number)=>n<=6?80:68,card:(n:number)=>n<=3?56:46,label:28,caption:48};
export const UI_FONT='"PingFang SC","Noto Sans CJK SC","Noto Sans SC",sans-serif';
export const CLAMP={extrapolateLeft:"clamp",extrapolateRight:"clamp"} as const;
// 统一缓动：入场快进慢停，强调轻微回弹，位移两端缓，退场先慢后快。
// SMOOTH：转场统一缓动（easeInOutCubic），两端速度为0，中点最快，交接帧落在中点。
export const SMOOTH=SMOOTH_RULE;
export const EASE={out:Easing.bezier(.16,1,.3,1),back:Easing.bezier(.3,1.38,.55,1),move:Easing.bezier(.65,0,.35,1),exit:Easing.bezier(.55,0,.8,.3)};
export const DUR=DUR_RULE;
export const enter=(t:number,at:number,d=DUR.enter,ease=EASE.out)=>interpolate(t,[at,at+d],[0,1],{...CLAMP,easing:ease});
export const mix=(a:number,b:number,p:number)=>a+(b-a)*p;
// 轮播焦点下标：随各张出场点用 SMOOTH 推进，两端速度为 0。
export const carouselIndex=(ats:number[],t:number,dur=DUR_RULE.carousel)=>carouselIndexOf(ats,t,dur);


// 多色板：黑金为底，冰蓝/青绿/暖橙/淡紫按卡片语义轮换（规则见 rules.mjs sceneTone/slideTones）。
export const toneOf=(name?:string):Tone=>TONES[name as ToneName]||TONES.gold;
export const rgba=(c:readonly number[],a:number)=>`rgba(${c[0]},${c[1]},${c[2]},${a})`;
// 卡片材质随色调：真·磨砂玻璃质感（半透明润色渐变 + 单层硬件 backdropFilter 柔焦折射 + 双层高光倒角边 + 深浮投影）。
// 注意：仅主卡片外壳开启单层 backdropFilter，内部子卡不做嵌套模糊，兼顾苹果级玻璃质感与低负载温和渲染。
export const toneSurface=(t:Tone,strong=false,blurPx=18):React.CSSProperties=>({
  background:`linear-gradient(142deg,${t.card[0]} 0%,${t.card[1]} 52%,${t.card[2]} 100%)`,
  backdropFilter:blurPx>0?`blur(${blurPx}px) saturate(148%)`:undefined,
  WebkitBackdropFilter:blurPx>0?`blur(${blurPx}px) saturate(148%)`:undefined,
  border:`1px solid ${rgba(t.glow,strong?.46:.32)}`,
  boxShadow:`0 28px 56px -16px rgba(0,0,0,.64),0 10px 24px -6px rgba(0,0,0,.36),0 0 ${strong?44:30}px ${rgba(t.glow,strong?.22:.13)},inset 0 1.5px 0 rgba(255,252,245,${strong?.42:.34}),inset 1px 0 0 ${rgba(t.glow,.22)},inset 0 -1px 0 rgba(0,0,0,.32)`,
});
// 轻量磨砂玻璃胶囊/标签材质（用于非卡片标签、章节胶囊、字幕条、悬浮标）
export const frostedPill=(glow:readonly number[],active=true,blurPx=14):React.CSSProperties=>({
  background:`linear-gradient(138deg,${rgba(glow,active?.30:.18)} 0%,rgba(26,22,18,${active?.54:.44}) 55%,rgba(14,12,10,${active?.64:.54}) 100%)`,
  backdropFilter:blurPx>0?`blur(${blurPx}px) saturate(145%)`:undefined,
  WebkitBackdropFilter:blurPx>0?`blur(${blurPx}px) saturate(145%)`:undefined,
  border:`1px solid ${rgba(glow,active?.52:.28)}`,
  boxShadow:`0 16px 32px -10px rgba(0,0,0,.58),0 0 ${active?24:14}px ${rgba(glow,active?.22:.10)},inset 0 1px 0 rgba(255,252,245,${active?.38:.24}),inset 1px 0 0 rgba(255,252,245,.12)`,
});
