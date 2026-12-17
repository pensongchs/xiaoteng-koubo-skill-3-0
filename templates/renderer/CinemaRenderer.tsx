import React from "react";
import {AbsoluteFill, Img, cancelRender, continueRender, delayRender, interpolate, useCurrentFrame, useVideoConfig} from "remotion";
import {samplePresenter} from "./presenterTimeline";
import {geomFor, guidedAnchor, guidedBoxes, negative, planTiming} from "./rules.mjs";
import {CLAMP, EASE, UI_FONT, enter, mix} from "./design";
import {footageTransform} from "./GuidedGraphics";
import {CountCtx} from "./ornaments";
import type {EditorialPlan, EditorialScene} from "./EditorialRenderer";

const cnFonts = new Map<string, Promise<void>>();
function useLocalFont(url: string) {
  const [handle] = React.useState(() => delayRender("加载本地中文字体"));
  React.useEffect(() => {
    if (!cnFonts.has(url)) {
      cnFonts.set(url, new FontFace("Puhui", `url(${url})`, {weight: "100 900"}).load().then(font => { document.fonts.add(font); }));
    }
    cnFonts.get(url)!.then(() => continueRender(handle)).catch(cancelRender);
    return () => continueRender(handle);
  }, [url, handle]);
}

// =========================================================================
// 4.0 实景融合风 · 精密物理 UI 光影体系（对标轨道 A 高定房产科普视觉基线）
// - 永久去蓝化：纯中性电影炭黑控光，严禁 AI 深蓝滤镜与廉价卡通粗黑描边/硬投影
// - 五大高定物理材质（暖黑曜石炭黑 / 拉丝胡桃铜 / 暖石棉纸配深墨黑字 / 深松烟绿 / 深漆朱砂）
//   均具备顶部定向柔光衰减 + 1px 顶部镜面高光棱 + 微距内嵌细框 + 三层真实空间投影
// - 形态因镜制宜：无框电影大字与黄铜细线 / 莱卡取景器视频框 / 精密光学拉帘 / 博物馆档案相框 /
//   压印朱砂火漆章 / 暖石棉纸精密图表 / 烟熏黑曜石声波字幕条 / 竖向无裁头人像窗 / 抠像三明治
// =========================================================================
const ACC = {
  gold: "#E7C178",       // 拉丝香槟金
  goldBright: "#F6DFAA", // 柔亮香槟金
  bronze: "#C99850",     // 建筑古铜
  amber: "#EBAA52",
  jade: "#5CD3AC",       // 矿物玉绿
  jadeSoft: "#96E8CA",
  coral: "#EB6D59",      // 朱砂珊瑚
  coralSoft: "#F6A092",
  crimson: "#C9382E",    // 漆器朱砂红
  ivory: "#F4EFE4",      // 典藏象牙白
  ivoryInk: "#1C1A17",   // 报刊深墨黑字（暖石棉纸最高质感对比）
  ivorySub: "#5E564B",
  warmWhite: "#FAF7F0",
  warmMute: "#C4BCB0",
} as const;

type SurfaceMaterial = "obsidian" | "walnut" | "stone" | "moss" | "oxblood";

const MATERIALS: Record<SurfaceMaterial, {
  bg: string; border: string; zenithGlow: string; topRim: string; shadow: string;
  ink: string; subInk: string; isLight?: boolean;
}> = {
  obsidian: {
    bg: "linear-gradient(180deg, rgba(28, 26, 24, 0.86) 0%, rgba(16, 15, 14, 0.82) 100%)",
    border: "rgba(255, 248, 236, 0.15)",
    zenithGlow: "radial-gradient(ellipse 82% 48% at 50% 0%, rgba(255, 248, 234, 0.09) 0%, transparent 72%)",
    topRim: "linear-gradient(90deg, rgba(255,248,236,0.03) 0%, rgba(255,248,236,0.34) 36%, rgba(246,223,170,0.30) 68%, rgba(255,248,236,0.03) 100%)",
    shadow: "0 2px 6px rgba(0,0,0,0.34), 0 18px 40px rgba(0,0,0,0.46), 0 36px 72px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,250,242,0.16), inset 0 -1px 0 rgba(0,0,0,0.55)",
    ink: "#FAF7F0",
    subInk: "#C4BCB0",
  },
  walnut: {
    bg: "linear-gradient(180deg, rgba(44, 33, 25, 0.88) 0%, rgba(25, 19, 14, 0.84) 100%)",
    border: "rgba(231, 193, 120, 0.24)",
    zenithGlow: "radial-gradient(ellipse 80% 48% at 50% 0%, rgba(246, 223, 170, 0.11) 0%, transparent 72%)",
    topRim: "linear-gradient(90deg, rgba(231,193,120,0.04) 0%, rgba(246,223,170,0.48) 50%, rgba(231,193,120,0.04) 100%)",
    shadow: "0 2px 6px rgba(0,0,0,0.34), 0 18px 42px rgba(10,6,3,0.48), 0 36px 72px rgba(0,0,0,0.26), inset 0 1px 0 rgba(255,238,204,0.18), inset 0 -1px 0 rgba(0,0,0,0.58)",
    ink: "#FDF8EF",
    subInk: "#D8C5A6",
  },
  moss: {
    bg: "linear-gradient(180deg, rgba(22, 35, 30, 0.88) 0%, rgba(13, 22, 19, 0.84) 100%)",
    border: "rgba(150, 232, 202, 0.22)",
    zenithGlow: "radial-gradient(ellipse 80% 48% at 50% 0%, rgba(168, 240, 214, 0.09) 0%, transparent 72%)",
    topRim: "linear-gradient(90deg, rgba(150,232,202,0.04) 0%, rgba(168,242,216,0.42) 50%, rgba(150,232,202,0.04) 100%)",
    shadow: "0 2px 6px rgba(0,0,0,0.32), 0 18px 40px rgba(4,12,10,0.46), 0 36px 72px rgba(0,0,0,0.26), inset 0 1px 0 rgba(210,255,238,0.16), inset 0 -1px 0 rgba(0,0,0,0.56)",
    ink: "#F4FBF8",
    subInk: "#B8D4C9",
  },
  oxblood: {
    bg: "linear-gradient(180deg, rgba(52, 22, 22, 0.90) 0%, rgba(30, 13, 14, 0.86) 100%)",
    border: "rgba(246, 160, 146, 0.26)",
    zenithGlow: "radial-gradient(ellipse 80% 48% at 50% 0%, rgba(255, 196, 184, 0.10) 0%, transparent 72%)",
    topRim: "linear-gradient(90deg, rgba(246,160,146,0.04) 0%, rgba(255,190,178,0.46) 50%, rgba(246,160,146,0.04) 100%)",
    shadow: "0 2px 6px rgba(0,0,0,0.34), 0 18px 42px rgba(18,4,4,0.48), 0 36px 72px rgba(0,0,0,0.26), inset 0 1px 0 rgba(255,214,206,0.16), inset 0 -1px 0 rgba(0,0,0,0.60)",
    ink: "#FFF7F5",
    subInk: "#DFB6B0",
  },
  stone: {
    bg: "linear-gradient(180deg, rgba(246, 241, 232, 0.96) 0%, rgba(235, 227, 213, 0.95) 100%)",
    border: "rgba(154, 122, 74, 0.34)",
    zenithGlow: "radial-gradient(ellipse 86% 44% at 50% 0%, rgba(255, 255, 255, 0.65) 0%, transparent 72%)",
    topRim: "linear-gradient(90deg, rgba(255,255,255,0.2) 0%, rgba(255,255,255,0.96) 50%, rgba(255,255,255,0.2) 100%)",
    shadow: "0 2px 6px rgba(0,0,0,0.18), 0 18px 40px rgba(8,6,4,0.36), 0 36px 68px rgba(0,0,0,0.22), inset 0 1px 0 rgba(255,255,255,0.95), inset 0 -1px 0 rgba(120,96,64,0.22)",
    ink: "#1C1A17",
    subInk: "#5E564B",
    isLight: true,
  },
};

const TONE_TO_MATERIAL: Record<string, SurfaceMaterial> = {
  gold: "walnut",
  ice: "obsidian",
  teal: "moss",
  ember: "oxblood",
  violet: "stone",
};

const RECESSED_WELL: React.CSSProperties = {
  background: "linear-gradient(180deg, rgba(8, 8, 7, 0.56) 0%, rgba(16, 15, 14, 0.42) 100%)",
  border: "1px solid rgba(255, 248, 236, 0.08)",
  boxShadow: "inset 0 2px 8px rgba(0, 0, 0, 0.55), 0 1px 0 rgba(255, 250, 242, 0.10)",
};

const RECESSED_LIGHT: React.CSSProperties = {
  background: "rgba(140, 118, 88, 0.08)",
  border: "1px solid rgba(140, 118, 88, 0.20)",
  boxShadow: "inset 0 1px 4px rgba(60, 44, 24, 0.08), 0 1px 0 rgba(255, 255, 255, 0.72)",
};

// 精密物理 UI 载体（单层硬件光学高光棱 + 内嵌细框 + 三层空间投影，绝不嵌套双层 backdropFilter）
const TactileSurface: React.FC<{
  material?: SurfaceMaterial;
  radius?: number;
  padding?: string;
  blur?: boolean;
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({material = "obsidian", radius = 16, padding = "22px 26px", blur = true, style, children}) => {
  const m = MATERIALS[material];
  return <div style={{
    position: "relative", borderRadius: radius, padding, boxSizing: "border-box",
    background: m.bg, border: `1px solid ${m.border}`,
    backdropFilter: !m.isLight && blur ? "blur(20px) saturate(118%)" : undefined,
    boxShadow: m.shadow, overflow: "hidden", ...style,
  }}>
    <div style={{position: "absolute", inset: 0, background: m.zenithGlow, pointerEvents: "none"}}/>
    <div style={{position: "absolute", top: 0, left: 18, right: 18, height: 1.5, background: m.topRim, pointerEvents: "none"}}/>
    <div style={{
      position: "absolute", inset: 5, borderRadius: Math.max(4, radius - 4), pointerEvents: "none",
      border: m.isLight ? "1px solid rgba(138, 108, 66, 0.14)" : "1px solid rgba(255, 250, 240, 0.05)",
    }}/>
    <div style={{position: "relative", width: "100%", height: "100%", display: "flex", flexDirection: "column"}}>{children}</div>
  </div>;
};

// 精致矢量图标（零系统 Emoji）
const ArchIcon: React.FC<{kind: "check" | "cross" | "alert" | "eye" | "shield" | "trend"; size?: number; color?: string}> = ({kind, size = 24, color = ACC.gold}) => {
  const p = {width: size, height: size, viewBox: "0 0 28 28", fill: "none", stroke: color, strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const};
  if (kind === "check") return <svg {...p}><circle cx="14" cy="14" r="10.5"/><path d="M9.2 14.2 L12.6 17.6 L19.2 10.6"/></svg>;
  if (kind === "cross") return <svg {...p}><circle cx="14" cy="14" r="10.5"/><path d="M10 10 L18 18 M18 10 L10 18"/></svg>;
  if (kind === "alert") return <svg {...p}><path d="M14 4 L24.5 22.5 H3.5 Z"/><path d="M14 10.5 V15.5"/><circle cx="14" cy="19.2" r="1" fill={color}/></svg>;
  if (kind === "eye") return <svg {...p}><path d="M3 14 C6.5 8 10 6.5 14 6.5 C18 6.5 21.5 8 25 14 C21.5 20 18 21.5 14 21.5 C10 21.5 6.5 20 3 14 Z"/><circle cx="14" cy="14" r="3.4"/></svg>;
  if (kind === "trend") return <svg {...p}><path d="M4 20 L10.5 13.5 L15 17 L23.5 8.5"/><path d="M18 8.5 H23.5 V14"/></svg>;
  return <svg {...p}><path d="M14 3.5 L22.5 7 V13.5 C22.5 18.8 18.8 22.8 14 24.5 C9.2 22.8 5.5 18.8 5.5 13.5 V7 Z"/><path d="M10.5 14 L13 16.5 L18 11"/></svg>;
};

// 建筑黄铜水平细线
const BrassRule: React.FC<{width?: string | number; color?: string; style?: React.CSSProperties}> = ({width = 240, color = ACC.gold, style}) => (
  <div style={{
    width, height: 1.5, borderRadius: 2,
    background: `linear-gradient(90deg, transparent, ${color} 32%, ${ACC.goldBright} 55%, transparent)`,
    ...style,
  }}/>
);

// 克制精确的朱砂删除线（用于破除误区，绝非涂鸦红笔）
const CoralStrike: React.FC<{text: string; t: number; at: number; fontSize: number; color?: string}> = ({text, t, at, fontSize, color = ACC.warmWhite}) => {
  const p = enter(t, at + 0.08, 0.28, EASE.move);
  return <span style={{position: "relative", display: "inline-block", fontSize, fontWeight: 900, color, opacity: mix(1, 0.54, p), lineHeight: 1.18}}>
    {text}
    <span style={{
      position: "absolute", left: -6, right: -6, top: "51%", height: 3.5, borderRadius: 2,
      background: ACC.coral, boxShadow: "0 1px 8px rgba(235,109,89,0.55)",
      transformOrigin: "0 50%", transform: `scaleX(${p})`,
    }}/>
  </span>;
};

// 压印漆器朱砂章（精密双线倒角边 + 物理阴影，绝非可爱贴纸）
const LacquerSeal: React.FC<{text: string; t: number; at: number; fontSize?: number; rotateDeg?: number; style?: React.CSSProperties}> = ({
  text, t, at, fontSize = 36, rotateDeg = -2.5, style,
}) => {
  if (t < at - 0.02) return null;
  const slam = interpolate(t, [at, at + 0.12, at + 0.22], [1.62, 0.94, 1], {...CLAMP, easing: EASE.out});
  const op = enter(t, at, 0.08);
  const settled = t > at + 0.28;
  return <div style={{
    position: "relative", display: "inline-flex", alignItems: "center", justifyContent: "center",
    padding: "10px 28px", borderRadius: 10,
    border: "1.5px solid rgba(246, 160, 146, 0.78)",
    background: "linear-gradient(180deg, rgba(118, 28, 26, 0.94) 0%, rgba(74, 16, 16, 0.95) 100%)",
    boxShadow: "0 4px 10px rgba(0,0,0,0.36), 0 18px 36px rgba(18,4,4,0.52), inset 0 1px 0 rgba(255,220,210,0.34), inset 0 -1px 0 rgba(0,0,0,0.48)",
    opacity: op,
    transform: settled ? `rotate(${rotateDeg}deg)` : `rotate(${rotateDeg}deg) scale(${slam.toFixed(4)})`,
    ...style,
  }}>
    <div style={{position: "absolute", inset: 4, borderRadius: 6, border: "1px solid rgba(255, 224, 212, 0.24)", pointerEvents: "none"}}/>
    <span style={{position: "relative", fontSize, fontWeight: 900, color: "#FFF7F4", letterSpacing: 2, textShadow: "0 2px 6px rgba(0,0,0,0.38)", whiteSpace: "nowrap"}}>
      {text}
    </span>
  </div>;
};

type TransitionKind = "whip" | "shutter" | "zoom" | "flash" | "split" | "tilt";
const TRANS_CYCLE: TransitionKind[] = ["whip", "shutter", "zoom", "flash", "split", "tilt"];

const fitFont = (text: string, maxPx: number, availW: number, minPx = 22) => {
  const w = [...String(text || "")].reduce((s, ch) => s + (/[0-9A-Za-z.%:/-]/.test(ch) ? 0.58 : /\s/.test(ch) ? 0.3 : 1.02), 0);
  return Math.max(minPx, Math.min(maxPx, Math.floor(availW / Math.max(1, w))));
};

const cleanCaption = (s: string) => s.replace(/[\p{P}\p{S}]+/gu, " ").replace(/\s+/g, " ").trim();

const chapterNumOf = (chapter?: string) => {
  const m = String(chapter || "").match(/0?[1-9]/);
  return m ? m[0].padStart(2, "0") : null;
};

const beatPulse = (t: number) => Math.pow(Math.abs(Math.sin(t * Math.PI * (112 / 60))), 8);

export function createCinemaRenderer(plan: EditorialPlan, assetBase: string, sourceFrameBase: string, hasMatte = true) {
  const G = geomFor(plan.meta.aspect, "cinema");
  const W = G.W, H = G.H, CANVAS: [number, number] = [W, H];
  const speakerBadge = (plan.meta.followCta?.name || "").split(/[·•\s|]/)[0].trim() || "主讲";
  const mediaFile = (file: string) => `${assetBase}/${file.split("/").map(encodeURIComponent).join("/")}`;
  const frameSource = (asset: string, time: number) =>
    `${sourceFrameBase}?asset=${encodeURIComponent(asset)}&frame=${Math.max(0, Math.round(time * plan.meta.fps))}`;

  const scenes = plan.scenes;
  const timing = planTiming({...plan, meta: {...plan.meta, style: "cinema"}} as EditorialPlan);
  const presenterChanges = timing.changes;
  const ST = new Map(timing.scenes.map(s => [s.scene as EditorialScene, s]));
  const st = (scene: EditorialScene) => ST.get(scene)!;

  const Photo: React.FC<{image?: string; crop?: string; style?: React.CSSProperties}> = ({image, crop, style}) =>
    image ? <Img src={mediaFile(image)} style={{width: "100%", height: "100%", objectFit: "cover", objectPosition: crop || "50% 50%", ...style}}/> : null;

  const Media: React.FC<{image?: string; video?: string; from: number; videoStart?: number; t: number; crop?: string}> = ({image, video, from, videoStart = 0, t, crop}) => {
    if (!video) return <Photo image={image} crop={crop}/>;
    return <Img src={frameSource(video, Math.max(0, t - from) + videoStart)} style={{width: "100%", height: "100%", objectFit: "cover", objectPosition: crop || "50% 50%"}}/>;
  };

  // =========================================================================
  // 1. 全幅实景铺底（纯中性电影炭黑控光，零蓝色滤镜！）+ 6 类动感光学转场
  // =========================================================================
  const CinemaSceneBackdrop: React.FC<{scene: EditorialScene; idx: number; t: number}> = ({scene, idx, t}) => {
    const dur = Math.max(0.2, scene.to - scene.from);
    const trans: TransitionKind = (scene as {transition?: TransitionKind}).transition || TRANS_CYCLE[idx % TRANS_CYCLE.length];
    const inP = enter(t, scene.from - 0.06, 0.30, EASE.out);
    const outP = 1 - enter(t, scene.to - 0.14, 0.24, EASE.exit);
    const vis = inP * outP;
    if (vis <= 0.001) return null;

    const bgVideo = (scene as {bgVideo?: string}).bgVideo || scene.video;
    const bgImage = (scene as {bgImage?: string}).bgImage || scene.image || scene.items?.find(x => x.image)?.image || plan.background;
    const reframed = Math.min(Math.max(t, scene.from), scene.to - 0.06);
    const camTf = footageTransform(scene.camera || (idx % 3 === 0 ? "push" : idx % 3 === 1 ? "track" : "pull"), (reframed - scene.from) / dur);

    // 保留全部 6 类高节奏转场，过渡丝滑利落（C1 连续收敛至稳态）
    let wrapTf: string | undefined;
    let clipPath: string | undefined;
    if (inP < 0.998) {
      if (trans === "whip") {
        const dir = idx % 2 === 0 ? 1 : -1;
        wrapTf = `translate3d(${((1 - inP) * 150 * dir).toFixed(1)}px,0,0) scale(${mix(1.06, 1, inP).toFixed(4)})`;
      } else if (trans === "zoom") {
        wrapTf = `scale(${mix(1.18, 1, inP).toFixed(4)})`;
      } else if (trans === "tilt") {
        const dir = idx % 2 === 0 ? 1 : -1;
        wrapTf = `translate3d(${((1 - inP) * 70 * dir).toFixed(1)}px,0,0) scale(${mix(1.06, 1, inP).toFixed(4)})`;
      } else if (trans === "shutter") {
        const pct = Math.round(inP * 118);
        clipPath = `polygon(0 0, ${Math.min(100, pct)}% 0, ${Math.max(0, pct - 18)}% 100%, 0 100%)`;
      } else if (trans === "split") {
        const half = Math.round((1 - inP) * 50);
        clipPath = `inset(0 ${half}% 0 ${half}%)`;
      }
    }

    // 克制的暖香槟光学闪瞬（绝非廉价彩虹扫光）
    const flashOp = trans === "flash"
      ? Math.max(0, 1 - Math.abs(t - scene.from) / 0.16) * 0.24
      : trans === "shutter"
        ? Math.max(0, 1 - Math.abs(t - scene.from) / 0.10) * 0.22
        : 0;

    const isMonitorScene = scene.visual === "footage" && scene.pip === "hidden" && (scene as {frameMode?: string}).frameMode === "monitor";
    const isFullClearFootage = scene.visual === "footage" && !isMonitorScene && scene.pip !== "cutout";
    const bgBrightness = isFullClearFootage ? 0.90 : scene.pip === "cutout" ? 0.72 : 0.48;
    const bgBlur = isFullClearFootage ? 0 : scene.pip === "cutout" ? 2 : 8;

    return <AbsoluteFill style={{opacity: vis, overflow: "hidden", clipPath, transform: wrapTf, zIndex: 10}}>
      {/* 100% 实景视频/摄影底片（保留原片自然影调） */}
      <AbsoluteFill style={{
        transform: camTf, transformOrigin: "50% 48%",
        filter: `brightness(${bgBrightness}) contrast(1.06) saturate(1.05)${bgBlur ? ` blur(${bgBlur}px)` : ""}`,
      }}>
        <Media image={bgImage} video={bgVideo} videoStart={scene.videoStart} from={scene.from} t={reframed} crop={scene.crop}/>
      </AbsoluteFill>

      {/* 纯中性暖黑曜石电影控光遮罩（严禁蓝色滤镜！） */}
      <AbsoluteFill style={{
        background: isFullClearFootage
          ? "linear-gradient(180deg, rgba(10,9,8,0.48) 0%, rgba(10,9,8,0.10) 26%, rgba(10,9,8,0.14) 68%, rgba(8,7,6,0.78) 100%)"
          : "linear-gradient(180deg, rgba(10,9,8,0.62) 0%, rgba(10,9,8,0.34) 42%, rgba(10,9,8,0.42) 72%, rgba(8,7,6,0.86) 100%)",
      }}/>

      {/* 光学暖白转场瞬闪 */}
      {flashOp > 0.008 && <AbsoluteFill style={{
        background: "radial-gradient(circle at 50% 44%, rgba(255,244,224,0.88), rgba(231,193,120,0.16) 62%, transparent 100%)",
        opacity: flashOp, pointerEvents: "none",
      }}/>}
    </AbsoluteFill>;
  };

  // =========================================================================
  // 2. 顶部居中烟熏黑曜石章节进度胶囊（轨道 A 标志性对称顶栏，0px 抖动！）
  // =========================================================================
  const TopChapterCapsule: React.FC<{t: number; activeScene?: EditorialScene}> = ({t, activeScene}) => {
    if (t < 3.4) return null;
    const op = enter(t, 3.4, 0.35, EASE.out);
    const num = chapterNumOf(activeScene?.chapter);
    const prog = Math.max(0.03, Math.min(1, t / Math.max(1, plan.meta.duration)));
    const signals = ["01", "02", "03", "04", "05"];
    const activeNumIdx = num ? signals.indexOf(num) : -1;

    return <div style={{
      position: "absolute", left: 56, right: 56, top: 118, zIndex: 42, pointerEvents: "none",
      display: "flex", justifyContent: "center", opacity: op,
    }}>
      <div style={{
        height: 44, padding: "0 20px", borderRadius: 999,
        background: "linear-gradient(180deg, rgba(24, 22, 20, 0.82) 0%, rgba(14, 13, 12, 0.78) 100%)",
        border: "1px solid rgba(255, 248, 236, 0.16)",
        boxShadow: "0 2px 6px rgba(0,0,0,0.28), 0 12px 28px rgba(0,0,0,0.42), inset 0 1px 0 rgba(255,250,242,0.20)",
        display: "inline-flex", alignItems: "center", gap: 14,
      }}>
        <span style={{fontSize: 16, fontWeight: 900, color: ACC.goldBright, letterSpacing: 1.2, whiteSpace: "nowrap"}}>
          {plan.meta.intro?.badge || "房产深度观察"}
        </span>
        <span style={{width: 1, height: 14, background: "rgba(255,248,236,0.18)"}}/>
        <div style={{display: "flex", alignItems: "center", gap: 6}}>
          {signals.map((sig, i) => {
            const isCur = i === activeNumIdx;
            const isPast = activeNumIdx > i;
            return <span key={sig} style={{
              width: 34, height: 24, borderRadius: 999,
              display: "grid", placeItems: "center",
              background: isCur ? "rgba(231, 193, 120, 0.22)" : "transparent",
              border: isCur ? "1px solid rgba(246, 223, 170, 0.55)" : "1px solid transparent",
              color: isCur ? "#FAF7F0" : isPast ? ACC.gold : "rgba(220,214,204,0.38)",
              fontSize: 14, fontWeight: 900, fontFamily: "monospace",
            }}>{sig}</span>;
          })}
        </div>
        <span style={{width: 1, height: 14, background: "rgba(255,248,236,0.18)"}}/>
        <div style={{width: 78, height: 3, borderRadius: 99, background: "rgba(255,248,236,0.16)", overflow: "hidden"}}>
          <div style={{width: `${(prog * 100).toFixed(1)}%`, height: "100%", background: `linear-gradient(90deg, ${ACC.gold}, ${ACC.goldBright})`}}/>
        </div>
      </div>
    </div>;
  };

  // =========================================================================
  // 3. 人物层：全屏跳切推镜 / Apple Vision 透明抠像 / 竖向无裁头高定边框小窗
  // =========================================================================
  const livePunchScale = (t: number) => {
    let punch = 0;
    for (const sc of scenes) {
      if (!sc.overlay && sc.pip !== "cutout") continue;
      const s = st(sc);
      const intense = sc.visual === "stamp" || sc.visual === "kinetic" || sc.visual === "ticker" || sc.visual === "parallel" || sc.pip === "cutout";
      const a = enter(t, s.start - 0.04, intense ? 0.18 : 0.28, EASE.out);
      const b = 1 - enter(t, s.end - 0.22, 0.24, EASE.exit);
      punch = Math.max(punch, (intense ? 0.088 : 0.042) * Math.min(a, b));
    }
    return 1.012 + Math.sin(t * 0.78) * 0.01 + punch;
  };

  const CinemaPresenter: React.FC<{t: number; activeScene?: EditorialScene}> = ({t, activeScene}) => {
    const state = samplePresenter(presenterChanges, t, CANVAS);
    if (state.opacity <= 0.002 && activeScene?.pip !== "cutout") return null;

    const isCutout = (state.kind === "cutout" || activeScene?.pip === "cutout") && hasMatte;
    const cutoutFallback = (state.kind === "cutout" || activeScene?.pip === "cutout") && !hasMatte;
    const srcUrl = frameSource("source", t);

    // 模式 A：Apple Vision 真人透明抠像前景（带克制电影轮廓光影）
    if (isCutout) {
      const matteUrl = frameSource("matte", t);
      const cutIn = activeScene ? enter(t, activeScene.from, 0.28, EASE.out) : 1;
      const cutScale = mix(0.95, 0.90, cutIn) + Math.sin(t * 0.75) * 0.007;
      const dy = Math.round(mix(205, 170, cutIn));
      const maskId = `xl-cutout-mask-${Math.round(t * plan.meta.fps)}`;

      return <>
        <Img src={srcUrl} style={{position: "absolute", width: 1, height: 1, opacity: 0.001, pointerEvents: "none"}}/>
        <Img src={matteUrl} style={{position: "absolute", width: 1, height: 1, opacity: 0.001, pointerEvents: "none"}}/>
        <div data-layout="presenter-cutout" style={{
          position: "absolute", left: 0, top: 0, width: W, height: H, zIndex: 28, pointerEvents: "none",
          transform: `translate3d(0,${dy}px,0) scale(${cutScale.toFixed(4)})`,
          transformOrigin: "50% 72%",
          filter: "drop-shadow(0 20px 38px rgba(0,0,0,0.72)) drop-shadow(0 -2px 14px rgba(231,193,120,0.16))",
        }}>
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{display: "block"}}>
            <defs>
              <mask id={maskId} maskUnits="userSpaceOnUse" style={{maskType: "luminance"}}>
                <image href={matteUrl} x={0} y={0} width={W} height={H} preserveAspectRatio="xMidYMid slice"/>
              </mask>
            </defs>
            <image href={srcUrl} x={0} y={0} width={W} height={H} preserveAspectRatio="xMidYMid slice" mask={`url(#${maskId})`}/>
          </svg>
        </div>
      </>;
    }

    // 模式 B：全屏真人 / 竖向无裁头黄金小窗（香槟金 1.5px 精密细框 + 三层物理投影）
    // 非 macOS 或未生成遮罩时，cutout 场景自动优雅降级为竖向黄金比例小窗（绝不崩溃、不遮挡中景标题）
    const [left, top, width, height, radius] = cutoutFallback ? [776, 860, 248, 320, 24] : state.box;
    const areaRatio = (width * height) / (W * H);
    const docked = interpolate(areaRatio, [0.42, 0.92], [1, 0], CLAMP);
    const punch = mix(1, livePunchScale(t), 1 - docked);

    const baseScale = Math.max(width / W, height / H);
    const effScale = baseScale * punch;
    const faceCenterY = plan.meta.faceCenterY ?? 0.40;
    const videoX = (width - W * effScale) * 0.5;
    const rawVideoY = height * 0.44 - H * effScale * (faceCenterY - 0.02);
    const videoY = Math.max(height - H * effScale, Math.min(0, rawVideoY));

    return <div data-layout={docked > 0.2 ? "presenter" : "presenter-full"} style={{
      position: "absolute", left: 0, top: 0, width, height, zIndex: docked > 0.2 ? 28 : 5,
      transform: `translate3d(${left}px,${top}px,0)`, opacity: state.opacity,
      borderRadius: radius,
      border: docked > 0.05 ? `1.5px solid rgba(246, 223, 170, ${(0.52 * docked).toFixed(2)})` : undefined,
      boxSizing: "border-box",
      boxShadow: docked > 0.05
        ? `0 2px 8px rgba(0,0,0,${(0.36 * docked).toFixed(2)}), 0 20px 44px rgba(0,0,0,${(0.56 * docked).toFixed(2)}), inset 0 1px 0 rgba(255,250,242,${(0.35 * docked).toFixed(2)})`
        : undefined,
      overflow: "hidden",
      background: "#100F0E",
    }}>
      <Img src={srcUrl} style={{
        position: "absolute", left: 0, top: 0, width: W, height: H, objectFit: "cover",
        transformOrigin: "0 0", transform: `translate3d(${videoX}px,${videoY}px,0) scale(${effScale})`,
      }}/>
      {docked > 0.5 && radius < 80 && <div style={{
        position: "absolute", left: 10, bottom: 10, padding: "4px 11px", borderRadius: 99,
        background: "linear-gradient(180deg, rgba(24,22,20,0.82), rgba(14,13,12,0.86))",
        border: "1px solid rgba(246,223,170,0.28)",
        display: "flex", alignItems: "center", gap: 6, opacity: (docked - 0.5) * 2,
      }}>
        <span style={{width: 6, height: 6, borderRadius: "50%", background: ACC.gold}}/>
        <span style={{fontSize: 13, fontWeight: 800, color: ACC.warmWhite, letterSpacing: 1}}>{speakerBadge}</span>
      </div>}
      {docked < 0.15 && <div style={{
        position: "absolute", inset: 0, pointerEvents: "none", opacity: 1 - docked * 6,
        background: "linear-gradient(180deg, rgba(10,9,8,0.34) 0%, transparent 24%, transparent 66%, rgba(8,7,6,0.68) 100%)",
      }}/>}
    </div>;
  };

  // =========================================================================
  // 4. 抠像三明治中景舞台（实景在后 -> 建筑级半透明古铜大字/无框电影标题/精密卡片在中 -> 抠像人物在前）
  // =========================================================================
  const CutoutSandwichMidground: React.FC<{scene: EditorialScene; t: number}> = ({scene, t}) => {
    const s = st(scene);
    const inP = enter(t, scene.from, 0.30, EASE.out);
    const outP = 1 - enter(t, scene.to - 0.2, 0.22, EASE.exit);
    const vis = inP * outP;
    if (vis <= 0.001) return null;

    const num = chapterNumOf(scene.chapter);
    const cues = scene.items.map((item, i) => ({...item, at: s.items[i]}));
    let activeIdx = 0;
    cues.forEach((c, i) => { if (t >= c.at - 0.05) activeIdx = i; });
    const ruleW = Math.round(enter(t, scene.from + 0.06, 0.34, EASE.out) * 340);

    return <AbsoluteFill style={{zIndex: 18, pointerEvents: "none", opacity: vis}}>
      {/* 人物身后建筑感古铜景深编号（克制半透拉丝香槟金，高级纵深！） */}
      {num && <div style={{
        position: "absolute", left: 0, right: 0, top: cues.length >= 4 ? 520 : 458, textAlign: "center",
        fontSize: 320, fontWeight: 900, lineHeight: 0.88, letterSpacing: -14,
        color: "rgba(231, 193, 120, 0.13)",
        WebkitTextStroke: "2px rgba(246, 223, 170, 0.34)",
        transform: inP < 0.995 ? `translate3d(0,${((1 - inP) * 44).toFixed(1)}px,0)` : undefined,
      }}>{num}</div>}

      {/* 上半天际区：无框电影大字 + 建筑黄铜细线 + 精密材质关键词芯片 */}
      <div style={{
        position: "absolute", left: 56, top: 192, width: 968, height: 500,
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-start", gap: 14,
      }}>
        {/* 烟熏黑曜石细眉胶囊 */}
        <div style={{
          display: "inline-flex", alignItems: "center", gap: 10,
          padding: "7px 24px", borderRadius: 999,
          background: "linear-gradient(180deg, rgba(28,26,24,0.84), rgba(16,15,14,0.80))",
          border: "1px solid rgba(231, 193, 120, 0.40)",
          boxShadow: "0 8px 24px rgba(0,0,0,0.44), inset 0 1px 0 rgba(255,250,242,0.22)",
          color: ACC.goldBright, fontSize: 22, fontWeight: 900, letterSpacing: 1.8,
          transform: inP < 0.995 ? `translate3d(0,${((1 - inP) * -18).toFixed(1)}px,0)` : undefined,
        }}>
          <span style={{width: 7, height: 7, borderRadius: "50%", background: ACC.coral}}/>
          {scene.chapter || "核心信号"}
        </div>

        {/* 无框电影感特粗主标题（严禁卡通粗黑边！） */}
        {scene.title && <div style={{
          fontSize: fitFont(scene.title, 76, 920, 44), fontWeight: 900, color: "#FFFBF2",
          textAlign: "center", lineHeight: 1.12, letterSpacing: 2,
          textShadow: "0 6px 26px rgba(6,5,4,0.78), 0 2px 6px rgba(0,0,0,0.65)",
          transform: inP < 0.995 ? `translate3d(0,${((1 - inP) * 22).toFixed(1)}px,0)` : undefined,
        }}>{scene.title}</div>}

        <BrassRule width={ruleW}/>

        {/* 精密物理质感关键词条（黑曜石 / 胡桃铜 / 朱砂，零倾斜、零卡通） */}
        <div style={{
          display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 14, width: "100%", marginTop: 6,
        }}>
          {cues.map((cue, i) => {
            const p = enter(t, cue.at, 0.28, EASE.out);
            if (t < cue.at - 0.04) return null;
            const cur = i === activeIdx;
            const isNeg = negative(cue.text || cue.sourceText);
            const mat: SurfaceMaterial = cur ? (isNeg ? "oxblood" : "walnut") : "obsidian";
            return <div key={i} style={{
              opacity: p,
              transform: p < 0.995 ? `translate3d(0,${((1 - p) * 18).toFixed(1)}px,0) scale(${mix(0.95, 1, p).toFixed(4)})` : undefined,
            }}>
              <TactileSurface material={mat} radius={12} padding="12px 26px" blur={false}>
                <div style={{display: "flex", alignItems: "center", gap: 12}}>
                  <span style={{fontSize: 17, fontWeight: 900, fontFamily: "monospace", color: isNeg ? ACC.coralSoft : ACC.gold}}>0{i + 1}</span>
                  <span style={{width: 1, height: 18, background: "rgba(255,248,236,0.22)"}}/>
                  <span style={{fontSize: fitFont(cue.text, 34, 420, 24), fontWeight: 900, color: MATERIALS[mat].ink}}>{cue.text}</span>
                </div>
              </TactileSurface>
            </div>;
          })}
        </div>
      </div>
    </AbsoluteFill>;
  };

  // =========================================================================
  // 5. 核心内容舞台（无人物全画幅 B-roll 或 竖向黄金小窗配合）
  //    全面采用轨道 A 精密物理 UI 光影体系：
  //    - footage: 莱卡精密取景器视频演示框 + 暖黑曜石/石棉纸实景解析条
  //    - card-stream (2张): 建筑光学拉帘对比 + 暖石棉纸深墨对决槽
  //    - card-stream (3+张): 博物馆典藏实拍档案相框栈 + 压印朱砂火漆章
  //    - chart: 暖石棉纸 / 黑曜石精工数据仪表（曲线/柱状/飞轮）
  //    - board: 建筑质感对比拆解板 / 阶梯核查单
  // =========================================================================
  const CinemaMainStage: React.FC<{scene: EditorialScene; t: number}> = ({scene, t}) => {
    const s = st(scene);
    const inP = enter(t, scene.from, 0.30, EASE.out);
    const outP = 1 - enter(t, scene.to - 0.16, 0.22, EASE.exit);
    const vis = inP * outP;
    if (vis <= 0.001) return null;

    const [bx, by, bw, bh] = guidedBoxes(G, scene, plan.meta.faceBox as [number, number, number, number] | undefined)[0];
    const isHidden = scene.pip === "hidden";
    const isSplit = scene.pip === "split";
    const cues = scene.items.map((item, i) => ({...item, at: s.items[i]}));
    let activeIdx = 0;
    cues.forEach((c, i) => { if (t >= c.at - 0.06) activeIdx = i; });
    const availHeadW = scene.pip === "pill" ? 660 : scene.pip === "rect" ? 690 : 720;
    const pulse = beatPulse(t);
    const sceneMat: SurfaceMaterial = TONE_TO_MATERIAL[(scene as {tone?: string}).tone || "gold"] || "obsidian";

    // 无框编辑部大字标头（彻底告别笨重大盒子！）
    const StageHeader = () => {
      if (isSplit) {
        return <TactileSurface material="obsidian" radius={12} padding="10px 20px" blur={false}>
          <div style={{display: "flex", alignItems: "center", justifyContent: "space-between"}}>
            <div style={{display: "flex", alignItems: "center", gap: 12}}>
              <span style={{fontSize: 18, fontWeight: 900, color: ACC.gold}}>{scene.chapter || "实景解析"}</span>
              <span style={{width: 1, height: 16, background: "rgba(255,248,236,0.22)"}}/>
              {scene.title && <span style={{fontSize: fitFont(scene.title, 34, 580, 24), fontWeight: 900, color: ACC.warmWhite}}>{scene.title}</span>}
            </div>
            <span style={{fontSize: 15, fontWeight: 800, color: ACC.coralSoft, letterSpacing: 1.5}}>LIVE</span>
          </div>
        </TactileSurface>;
      }
      if (isHidden) {
        return <div style={{
          display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 8, padding: "4px 6px",
          transform: inP < 0.995 ? `translate3d(0,${((1 - inP) * -14).toFixed(1)}px,0)` : undefined,
        }}>
          <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%"}}>
            <div style={{display: "flex", alignItems: "center", gap: 12}}>
              <span style={{width: 24, height: 2, background: ACC.gold}}/>
              <span style={{fontSize: 21, fontWeight: 900, color: ACC.goldBright, letterSpacing: 1.5}}>
                {scene.chapter || "实景观察"}
              </span>
            </div>
            <span style={{
              padding: "4px 12px", borderRadius: 999,
              background: "rgba(24,22,20,0.72)", border: "1px solid rgba(255,248,236,0.16)",
              color: ACC.warmMute, fontSize: 15, fontWeight: 800, letterSpacing: 1.2,
            }}>实景剖析</span>
          </div>
          {scene.title && <div style={{
            fontSize: fitFont(scene.title, 54, 920, 34), fontWeight: 900, color: "#FFFBF2",
            lineHeight: 1.12, letterSpacing: 1.2, textShadow: "0 4px 18px rgba(0,0,0,0.68)",
          }}>{scene.title}</div>}
        </div>;
      }
      return null;
    };

    return <AbsoluteFill style={{zIndex: 20, opacity: vis, pointerEvents: "none"}}>
      {/* 角落竖向小窗（rect / pill / circle）时的左上无框电影标题块 */}
      {!isSplit && !isHidden && <div style={{
        position: "absolute", left: 56, top: 186, width: availHeadW, height: scene.pip === "circle" ? 216 : 316,
        display: "flex", flexDirection: "column", justifyContent: "center", gap: 12,
        transform: inP < 0.995 ? `translate3d(0,${((1 - inP) * 16).toFixed(1)}px,0)` : undefined,
      }}>
        <div style={{display: "inline-flex", alignSelf: "flex-start", alignItems: "center", gap: 10}}>
          <span style={{width: 20, height: 2, background: ACC.gold}}/>
          <span style={{fontSize: 21, fontWeight: 900, color: ACC.goldBright, letterSpacing: 1.6}}>{scene.chapter || "实景拆解"}</span>
        </div>
        {scene.title && <div style={{
          fontSize: fitFont(scene.title, 54, availHeadW - 10, 34), fontWeight: 900, color: "#FFFBF2",
          lineHeight: 1.14, letterSpacing: 1, textShadow: "0 5px 22px rgba(0,0,0,0.72)",
        }}>{scene.title}</div>}
        <BrassRule width={Math.round(enter(t, s.start + 0.08, 0.35, EASE.out) * 260)}/>
      </div>}

      <div style={{position: "absolute", left: bx, top: by, width: bw, height: bh, display: "flex", flexDirection: "column", gap: 18}}>
        <StageHeader/>

        {/* ================================================================
            模块 1：莱卡取景器精密视频演示框（footage）—— 零廉价虚线靶点！
           ================================================================ */}
        {scene.visual === "footage" && (() => {
          const curCue = cues[activeIdx] || cues[0];
          const dur = Math.max(0.2, scene.to - scene.from);
          const prog = Math.max(0, Math.min(1, (t - scene.from) / dur));
          const isMonitor = isHidden || isSplit || (scene as {frameMode?: string}).frameMode === "monitor";
          const mm = String(Math.floor(t / 60)).padStart(2, "0");
          const ss = String(Math.floor(t % 60)).padStart(2, "0");
          const ff = String(Math.floor((t % 1) * 30)).padStart(2, "0");

          return <div style={{flex: 1, minHeight: 0, display: "flex", flexDirection: "column", justifyContent: isMonitor ? "center" : "flex-end", gap: 18}}>
            {isMonitor && <div style={{
              flex: 1, minHeight: 0, maxHeight: isHidden ? 680 : 480,
              borderRadius: 18, overflow: "hidden", position: "relative",
              background: "#0E0D0C",
              border: "1px solid rgba(246, 223, 170, 0.34)",
              boxShadow: "0 4px 12px rgba(0,0,0,0.42), 0 28px 60px rgba(0,0,0,0.62), inset 0 1px 0 rgba(255,250,242,0.28)",
              transform: inP < 0.995 ? `scale(${mix(0.95, 1, inP).toFixed(4)})` : undefined,
            }}>
              {/* 视频框内播放高清动态实景视频 */}
              <div style={{width: "100%", height: "100%", transform: footageTransform(scene.camera || "push", prog)}}>
                <Media image={scene.image} video={scene.video} videoStart={scene.videoStart} from={scene.from} t={Math.min(t, scene.to - 0.06)} crop={scene.crop}/>
              </div>

              {/* 精密黄铜四角 L 型建筑取景框 */}
              {[
                {left: 18, top: 18, borderTop: "2px solid rgba(246,223,170,0.85)", borderLeft: "2px solid rgba(246,223,170,0.85)"},
                {right: 18, top: 18, borderTop: "2px solid rgba(246,223,170,0.85)", borderRight: "2px solid rgba(246,223,170,0.85)"},
                {left: 18, bottom: 22, borderBottom: "2px solid rgba(246,223,170,0.85)", borderLeft: "2px solid rgba(246,223,170,0.85)"},
                {right: 18, bottom: 22, borderBottom: "2px solid rgba(246,223,170,0.85)", borderRight: "2px solid rgba(246,223,170,0.85)"},
              ].map((stBox, k) => <div key={k} style={{position: "absolute", width: 24, height: 24, ...stBox}}/>)}

              {/* 左上精密光学 REC 遥测条 + 右上等宽时码 */}
              <div style={{
                position: "absolute", left: 32, top: 30, padding: "6px 14px", borderRadius: 8,
                background: "rgba(18,16,15,0.78)", border: "1px solid rgba(255,248,236,0.18)",
                display: "flex", alignItems: "center", gap: 8,
              }}>
                <span style={{width: 8, height: 8, borderRadius: "50%", background: ACC.coral, opacity: 0.45 + pulse * 0.55}}/>
                <span style={{fontSize: 16, fontWeight: 800, color: ACC.warmWhite, letterSpacing: 1.4}}>实景采样</span>
              </div>
              <div style={{
                position: "absolute", right: 32, top: 30, padding: "6px 14px", borderRadius: 8,
                background: "rgba(18,16,15,0.78)", border: "1px solid rgba(231,193,120,0.34)",
                color: ACC.goldBright, fontSize: 16, fontWeight: 800, fontFamily: "monospace", letterSpacing: 1,
              }}>{mm}:{ss}:{ff}</div>

              {/* 画面右下角精致建筑浮标（实体材质，绝非虚线圆圈！） */}
              {curCue && <div style={{position: "absolute", right: 28, bottom: 28}}>
                <TactileSurface material="obsidian" radius={10} padding="10px 18px" blur={false}>
                  <div style={{display: "flex", alignItems: "center", gap: 10}}>
                    <ArchIcon kind="eye" size={20} color={ACC.goldBright}/>
                    <span style={{fontSize: 22, fontWeight: 900, color: ACC.warmWhite}}>{curCue.label || curCue.text}</span>
                  </div>
                </TactileSurface>
              </div>}

              {/* 底部极细香槟金进度细线 */}
              <div style={{position: "absolute", left: 0, right: 0, bottom: 0, height: 3, background: "rgba(255,248,236,0.16)"}}>
                <div style={{width: `${(prog * 100).toFixed(1)}%`, height: "100%", background: `linear-gradient(90deg, ${ACC.bronze}, ${ACC.goldBright})`}}/>
              </div>
            </div>}

            {/* 下方精密材质解析条（当前项为暖石棉纸深墨黑字或拉丝胡桃铜，层次高级！） */}
            <div style={{display: "flex", flexDirection: "column", gap: 12}}>
              {cues.map((cue, i) => {
                if (t < cue.at - 0.04) return null;
                const cp = enter(t, cue.at, 0.28, EASE.out), cur = i === activeIdx;
                const mat: SurfaceMaterial = cur ? "stone" : "obsidian";
                return <div key={i} style={{
                  opacity: cp,
                  transform: cp < 0.995 ? `translate3d(${((1 - cp) * -22).toFixed(1)}px,0,0)` : undefined,
                }}>
                  <TactileSurface material={mat} radius={14} padding="16px 24px" blur={false}>
                    <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16}}>
                      <div style={{display: "flex", alignItems: "center", gap: 16}}>
                        <span style={{
                          padding: "4px 11px", borderRadius: 6, fontFamily: "monospace", fontSize: 18, fontWeight: 900,
                          background: cur ? ACC.ivoryInk : "rgba(231,193,120,0.16)",
                          color: cur ? ACC.goldBright : ACC.gold,
                        }}>0{i + 1}</span>
                        <span style={{fontSize: fitFont(cue.text, 38, bw - 230, 26), fontWeight: 900, color: MATERIALS[mat].ink}}>{cue.text}</span>
                      </div>
                      <span style={{
                        fontSize: 18, fontWeight: 800, whiteSpace: "nowrap",
                        color: cur ? ACC.crimson : ACC.warmMute,
                      }}>{cue.label || "现场核验"}</span>
                    </div>
                  </TactileSurface>
                </div>;
              })}
            </div>
          </div>;
        })()}

        {/* ================================================================
            模块 2：2 张图为「建筑级光学左右拉帘对比」
                   3+ 张图为「博物馆典藏档案相框栈（无胶带、精细内框、压印朱砂章）」
           ================================================================ */}
        {scene.visual === "card-stream" && (() => {
          const slides = (s.slides.length ? s.slides : scene.items.map((it, i) => ({...it, at: s.items[i]})));
          let slIdx = 0;
          slides.forEach((sl, i) => { if (t >= sl.at - 0.08) slIdx = i; });

          // ── A. 两张图：精密光学实景拉帘对比 ──
          if (slides.length === 2) {
            const s1 = slides[0], s2 = slides[1];
            const wipeBase = enter(t, s2.at, 0.62, EASE.out);
            const breathe = t > s2.at + 0.62 ? Math.sin((t - s2.at - 0.62) * 1.8) * 5.0 : 0;
            const splitPct = t < s2.at ? 100 : Math.max(24, Math.min(82, mix(96, 48, wipeBase) + breathe));
            const s2p = enter(t, s2.at, 0.32, EASE.out);

            return <div style={{flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: 18}}>
              <div style={{
                flex: 1, minHeight: 0, borderRadius: 18, overflow: "hidden", position: "relative",
                border: "1px solid rgba(246, 223, 170, 0.36)", background: "#0E0D0C",
                boxShadow: "0 4px 12px rgba(0,0,0,0.4), 0 28px 58px rgba(0,0,0,0.62), inset 0 1px 0 rgba(255,250,242,0.28)",
              }}>
                <AbsoluteFill>
                  <Media image={s2.image} video={s2.video} videoStart={s2.videoStart} from={s2.at} t={t} crop={s2.crop}/>
                </AbsoluteFill>
                <AbsoluteFill style={{clipPath: `inset(0 ${(100 - splitPct).toFixed(2)}% 0 0)`}}>
                  <Media image={s1.image} video={s1.video} videoStart={s1.videoStart} from={s1.at} t={t} crop={s1.crop}/>
                </AbsoluteFill>

                {/* 左上暖石棉纸深墨标（曾经） */}
                <div style={{position: "absolute", left: 18, top: 18}}>
                  <TactileSurface material="stone" radius={8} padding="7px 16px" blur={false}>
                    <div style={{display: "flex", alignItems: "center", gap: 8}}>
                      <ArchIcon kind="check" size={18} color="#2F7A5E"/>
                      <span style={{fontSize: 20, fontWeight: 900, color: ACC.ivoryInk}}>{s1.label || "曾经"}</span>
                    </div>
                  </TactileSurface>
                </div>

                {/* 右上深漆朱砂标（如今） */}
                {s2p > 0.02 && <div style={{position: "absolute", right: 18, top: 18, opacity: s2p}}>
                  <TactileSurface material="oxblood" radius={8} padding="7px 16px" blur={false}>
                    <div style={{display: "flex", alignItems: "center", gap: 8}}>
                      <ArchIcon kind="cross" size={18} color={ACC.coralSoft}/>
                      <span style={{fontSize: 20, fontWeight: 900, color: "#FFF7F5"}}>{s2.label || "如今"}</span>
                    </div>
                  </TactileSurface>
                </div>}

                {/* 精密拉丝香槟金光学分界线 + 机械游标旋钮 */}
                {t >= s2.at - 0.02 && <div style={{
                  position: "absolute", top: 0, bottom: 0, left: `${splitPct.toFixed(2)}%`,
                  width: 3, marginLeft: -1.5,
                  background: `linear-gradient(180deg, ${ACC.goldBright}, ${ACC.gold} 50%, ${ACC.bronze})`,
                  boxShadow: "0 0 18px rgba(231,193,120,0.75)",
                }}>
                  <div style={{
                    position: "absolute", left: "50%", top: "50%", width: 54, height: 54, borderRadius: "50%",
                    transform: "translate(-50%,-50%)",
                    background: "linear-gradient(180deg, rgba(36,30,24,0.95), rgba(18,15,12,0.95))",
                    border: "1.5px solid rgba(246,223,170,0.85)",
                    boxShadow: "0 6px 20px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,250,242,0.35)",
                    display: "grid", placeItems: "center",
                    fontSize: 19, fontWeight: 900, color: ACC.goldBright, letterSpacing: -1,
                  }}>◄►</div>
                </div>}
              </div>

              {/* 底部暖石棉纸精工对决槽（纯正深墨黑字 #1C1A17） */}
              <TactileSurface material="stone" radius={16} padding="18px 26px" blur={false}>
                <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", gap: 18}}>
                  <div style={{flex: 1, textAlign: "center"}}>
                    <div style={{fontSize: 16, fontWeight: 800, color: ACC.ivorySub, marginBottom: 4}}>{s1.label || "曾经"}</div>
                    <CoralStrike text={s1.text || ""} t={t} at={s2.at + 0.14} fontSize={fitFont(s1.text || "", 34, 380, 24)} color={ACC.ivoryInk}/>
                  </div>
                  <div style={{
                    width: 44, height: 44, borderRadius: "50%", flexShrink: 0,
                    background: ACC.ivoryInk, color: ACC.goldBright,
                    display: "grid", placeItems: "center", fontSize: 22, fontWeight: 900,
                    boxShadow: "0 4px 12px rgba(0,0,0,0.22)",
                  }}>→</div>
                  <div style={{flex: 1, textAlign: "center", opacity: s2p}}>
                    <div style={{fontSize: 16, fontWeight: 800, color: ACC.crimson, marginBottom: 4}}>{s2.label || "如今"}</div>
                    <div style={{fontSize: fitFont(s2.text || "", 36, 380, 24), fontWeight: 900, color: ACC.ivoryInk}}>{s2.text}</div>
                  </div>
                </div>
              </TactileSurface>
            </div>;
          }

          // ── B. 3+ 张图：博物馆典藏实拍档案相框栈（无胶带、精密黑曜石/石棉纸双层框 + 压印朱砂章！）──
          const activeSlide = slides[slIdx];
          const flashOp = Math.max(0, 1 - Math.abs(t - activeSlide.at) / 0.10) * 0.28;
          return <div style={{flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: 16}}>
            {/* 顶部烟熏黑曜石分段索引条 */}
            <div style={{display: "flex", gap: 10}}>
              {slides.map((item, i) => {
                const cur = i === slIdx, done = i < slIdx;
                return <div key={i} style={{
                  flex: 1, padding: "10px 10px", borderRadius: 10, textAlign: "center",
                  background: cur
                    ? "linear-gradient(180deg, rgba(48,36,26,0.92), rgba(28,20,14,0.90))"
                    : "linear-gradient(180deg, rgba(26,24,22,0.78), rgba(16,15,14,0.74))",
                  border: cur ? "1px solid rgba(246,223,170,0.58)" : "1px solid rgba(255,248,236,0.12)",
                  boxShadow: cur ? "0 8px 20px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,244,220,0.28)" : undefined,
                  color: cur ? ACC.goldBright : done ? ACC.warmWhite : "rgba(220,214,204,0.48)",
                  fontSize: 19, fontWeight: 900,
                }}>0{i + 1} · {item.label || item.text}</div>;
              })}
            </div>

            {/* 博物馆典藏实拍档案相框栈 */}
            <div style={{flex: 1, minHeight: 0, position: "relative"}}>
              {slides.map((sl, i) => {
                if (t < sl.at - 0.04) return null;
                const isTop = i === slIdx;
                const enterP = enter(t, sl.at, 0.30, EASE.out);
                const dir = i % 2 === 0 ? -1 : 1;
                const stackOffset = isTop ? 0 : (slIdx - i) * 14;
                const scale = isTop ? mix(0.92, 1, enterP) : Math.max(0.90, 1 - (slIdx - i) * 0.04);

                return <div key={i} style={{
                  position: "absolute", inset: "6px 8px 10px", zIndex: i + 1,
                  opacity: isTop ? enterP : 0.65,
                  transform: isTop && enterP >= 0.995
                    ? undefined
                    : `translate3d(${((1 - enterP) * 90 * dir).toFixed(1)}px, ${stackOffset}px, 0) scale(${scale.toFixed(4)})`,
                }}>
                  <TactileSurface material="stone" radius={18} padding="16px 16px 22px" blur={false} style={{height: "100%"}}>
                    <div style={{flex: 1, minHeight: 0, borderRadius: 10, overflow: "hidden", position: "relative", border: "1px solid rgba(138,108,66,0.28)"}}>
                      <Media image={sl.image} video={sl.video} videoStart={sl.videoStart} from={sl.at} t={t} crop={sl.crop}/>
                      <div style={{
                        position: "absolute", left: 14, top: 14, padding: "5px 14px", borderRadius: 6,
                        background: "rgba(18,16,15,0.82)", border: "1px solid rgba(246,223,170,0.34)",
                        color: ACC.goldBright, fontSize: 18, fontWeight: 900, letterSpacing: 1,
                      }}>档案 0{i + 1} · {sl.label || "实拍"}</div>
                    </div>
                    <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 10px 0", position: "relative"}}>
                      <div style={{display: "flex", alignItems: "center", gap: 14}}>
                        <span style={{width: 4, height: 34, borderRadius: 2, background: ACC.crimson}}/>
                        <span style={{fontSize: fitFont(sl.text || "", 42, bw - 260, 28), fontWeight: 900, color: ACC.ivoryInk}}>{sl.text}</span>
                      </div>
                      <span style={{fontSize: 20, fontWeight: 800, color: ACC.ivorySub, fontFamily: "monospace"}}>0{i + 1} / 0{slides.length}</span>
                      {isTop && <LacquerSeal text="实景印证" t={t} at={sl.at + 0.22} fontSize={22} rotateDeg={-4} style={{position: "absolute", right: 92, top: -34, padding: "7px 18px"}}/>}
                    </div>
                  </TactileSurface>
                </div>;
              })}
              {flashOp > 0.008 && <div style={{position: "absolute", inset: 0, borderRadius: 18, background: "#FFF8EE", opacity: flashOp, zIndex: 20, pointerEvents: "none"}}/>}
            </div>
          </div>;
        })()}

        {/* ================================================================
            模块 3：精工数据仪表图表（chart: trend / bars / cycle）
            交替采用「暖石棉纸深墨黑字」与「暖黑曜石炭黑」精密材质
           ================================================================ */}
        {scene.visual === "chart" && (() => {
          const ck = scene.chartKind || "trend";
          const useLight = ck !== "cycle"; // trend & bars 用高级暖石棉纸（深墨黑字）；cycle 用深沉暖黑曜石！
          const mat: SurfaceMaterial = useLight ? "stone" : "obsidian";
          const m = MATERIALS[mat];
          const axisInk = useLight ? ACC.ivoryInk : ACC.warmMute;
          const gridLine = useLight ? "rgba(28,26,23,0.14)" : "rgba(255,248,236,0.12)";
          const baseLine = useLight ? "rgba(28,26,23,0.48)" : "rgba(246,223,170,0.42)";

          return <TactileSurface material={mat} radius={20} padding="24px 28px" blur={!useLight} style={{flex: 1, minHeight: 0}}>
            {/* 精工图表眉标 */}
            <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: `1px solid ${useLight ? "rgba(138,108,66,0.28)" : "rgba(255,248,236,0.14)"}`, paddingBottom: 14, marginBottom: 14}}>
              <div style={{display: "flex", alignItems: "center", gap: 12}}>
                <ArchIcon kind="trend" size={24} color={useLight ? ACC.crimson : ACC.goldBright}/>
                <span style={{fontSize: 26, fontWeight: 900, color: m.ink}}>{isHidden ? "趋势量化拆解" : (scene.title || "核心趋势图解")}</span>
              </div>
              <span style={{fontSize: 17, fontWeight: 800, color: useLight ? ACC.crimson : ACC.coralSoft, letterSpacing: 1.2}}>● 关键预警</span>
            </div>

            {ck === "trend" && (() => {
              const iw = bw - 60, chartH = Math.round((bh - (isHidden ? 350 : 280)) * 0.72);
              const x0 = 54, x1 = iw - 22, yTop = 28, yBot = Math.max(185, chartH - 28);
              const d1 = enter(t, (cues[0]?.at ?? s.start) + 0.04, 0.70, EASE.out);
              const d2 = enter(t, (cues[1]?.at ?? s.start + 1.0) + 0.04, 0.70, EASE.out);
              const crossP = enter(t, (cues[1]?.at ?? s.start + 1.0) + 0.36, 0.32, EASE.out);
              const upPath = `M ${x0} ${yBot - 22} C ${mix(x0, x1, 0.35)} ${yBot - 30} ${mix(x0, x1, 0.6)} ${mix(yBot, yTop, 0.56)} ${x1} ${yTop + 14}`;
              const dnPath = `M ${x0} ${yTop + 22} C ${mix(x0, x1, 0.35)} ${yTop + 30} ${mix(x0, x1, 0.62)} ${mix(yTop, yBot, 0.66)} ${x1} ${yBot - 16}`;
              const crossX = mix(x0, x1, 0.555), crossY = mix(yTop, yBot, 0.505);
              const shown = cues.slice(0, 3).filter(c => t >= c.at - 0.06);

              return <div style={{flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 14}}>
                <div style={{position: "relative", width: iw, height: yBot + 24}}>
                  <svg width={iw} height={yBot + 24} style={{overflow: "visible"}}>
                    {[[0, "高"], [0.5, "中"], [1, "低"]].map(([r, lab], idx) => {
                      const yy = mix(yTop, yBot, r as number);
                      return <g key={idx}>
                        <line x1={x0} y1={yy} x2={x1} y2={yy} stroke={idx === 2 ? baseLine : gridLine} strokeWidth={idx === 2 ? 2 : 1} strokeDasharray={idx === 2 ? undefined : "6 6"}/>
                        <text x={x0 - 14} y={yy + 7} textAnchor="end" fill={axisInk} fontSize={20} fontWeight={800}>{lab}</text>
                      </g>;
                    })}
                    <path d={`${upPath} L ${x1} ${yBot} L ${x0} ${yBot} Z`} fill="rgba(201,56,46,0.11)" opacity={d1}/>
                    <path d={`${dnPath} L ${x1} ${yBot} L ${x0} ${yBot} Z`} fill="rgba(47,122,94,0.10)" opacity={d2}/>
                    <path d={upPath} fill="none" stroke={ACC.crimson} strokeWidth={6} strokeLinecap="round" pathLength={1} strokeDasharray={`${d1} 1`}/>
                    <path d={dnPath} fill="none" stroke="#2F7A5E" strokeWidth={6} strokeLinecap="round" pathLength={1} strokeDasharray={`${d2} 1`}/>
                    {crossP > 0.01 && <g opacity={crossP}>
                      <circle cx={crossX} cy={crossY} r={(22 + pulse * 4) * crossP} fill="rgba(201,56,46,0.14)" stroke={ACC.crimson} strokeWidth={2.2}/>
                      <circle cx={crossX} cy={crossY} r={5} fill={ACC.crimson}/>
                      <rect x={crossX - 62} y={crossY - 68} width={124} height={34} rx={6} fill={ACC.ivoryInk}/>
                      <text x={crossX} y={crossY - 45} textAnchor="middle" fill={ACC.goldBright} fontSize={19} fontWeight={900}>风险拐点</text>
                    </g>}
                  </svg>
                  <div style={{position: "absolute", right: 12, top: 2, padding: "4px 14px", borderRadius: 6, background: ACC.crimson, color: "#FFF7F5", fontSize: 19, fontWeight: 900, opacity: d1}}>{cues[0]?.label || "出租率 ↑"}</div>
                  <div style={{position: "absolute", right: 12, bottom: 28, padding: "4px 14px", borderRadius: 6, background: "#2F7A5E", color: "#F4FBF8", fontSize: 19, fontWeight: 900, opacity: d2}}>{cues[1]?.label || "自住率 ↓"}</div>
                </div>
                <div style={{display: "flex", gap: 12}}>
                  {shown.map((cue, i) => {
                    const cur = i === activeIdx;
                    return <div key={i} style={{
                      flex: 1, padding: "14px 18px", borderRadius: 12,
                      ...(cur ? {background: ACC.ivoryInk, border: "1px solid rgba(231,193,120,0.45)"} : RECESSED_LIGHT),
                    }}>
                      <div style={{fontSize: 16, fontWeight: 800, color: cur ? ACC.goldBright : (i === 0 ? ACC.crimson : "#2F7A5E"), marginBottom: 4}}>0{i + 1} · {cue.label || "信号"}</div>
                      <div style={{fontSize: fitFont(cue.text, 30, Math.floor(iw / Math.max(1, shown.length)) - 36, 22), fontWeight: 900, color: cur ? "#FAF7F0" : ACC.ivoryInk}}>{cue.text}</div>
                    </div>;
                  })}
                </div>
              </div>;
            })()}

            {ck === "bars" && (() => {
              const count = Math.max(2, cues.length);
              const heights = count === 3 ? [0.88, 0.56, 0.24] : [0.86, 0.32];
              const barGrads = [
                "linear-gradient(180deg, #3A8D6E 0%, #245E49 100%)",
                "linear-gradient(180deg, #D99B48 0%, #A9722A 100%)",
                "linear-gradient(180deg, #C9382E 0%, #8E221B 100%)",
              ];
              const arrowP = enter(t, (cues[count - 1]?.at ?? s.start + 1.2), 0.45, EASE.out);
              return <div style={{flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", position: "relative"}}>
                {arrowP > 0.01 && <svg width="100%" height={110} viewBox="0 0 860 110" style={{position: "absolute", left: 0, top: 8, pointerEvents: "none", overflow: "visible"}}>
                  <defs><marker id="archCrimsonArr" markerWidth="10" markerHeight="10" refX="7" refY="5" orient="auto"><path d="M0,1 L9,5 L0,9 Z" fill={ACC.crimson}/></marker></defs>
                  <path d="M 150 22 Q 440 16 720 102" fill="none" stroke={ACC.crimson} strokeWidth={4.5} strokeDasharray="10 7" strokeLinecap="round" markerEnd="url(#archCrimsonArr)" opacity={arrowP}/>
                </svg>}
                <div style={{flex: 1, display: "flex", alignItems: "flex-end", justifyContent: "space-around", gap: 28, padding: "48px 14px 0", borderBottom: `2px solid ${baseLine}`}}>
                  {cues.map((cue, i) => {
                    const bp = enter(t, cue.at + 0.04, 0.52, EASE.out), cur = i === activeIdx;
                    return <div key={i} style={{flex: 1, height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", gap: 10}}>
                      <span style={{
                        padding: "5px 14px", borderRadius: 6, fontSize: 19, fontWeight: 900, opacity: bp,
                        background: cur ? ACC.ivoryInk : "rgba(28,26,23,0.09)",
                        color: cur ? ACC.goldBright : ACC.ivoryInk,
                      }}>{cue.label || `0${i + 1}`}</span>
                      <div style={{
                        width: "60%", maxWidth: 154, height: `${Math.max(12, Math.round((heights[i] ?? 0.4) * bp * 100))}%`,
                        borderRadius: "8px 8px 0 0", background: barGrads[i] || barGrads[2],
                        boxShadow: "0 8px 22px rgba(0,0,0,0.18), inset 0 1px 0 rgba(255,255,255,0.35)",
                      }}/>
                    </div>;
                  })}
                </div>
                <div style={{display: "flex", justifyContent: "space-around", paddingTop: 14}}>
                  {cues.map((cue, i) => <div key={i} style={{fontSize: 30, fontWeight: 900, color: i === activeIdx ? ACC.crimson : ACC.ivoryInk, opacity: enter(t, cue.at, 0.22)}}>{cue.text}</div>)}
                </div>
              </div>;
            })()}

            {ck === "cycle" && (() => {
              const iw = bw - 60, ih = Math.max(420, bh - (isHidden ? 240 : 190));
              const cx = iw / 2, cy = ih * 0.5, rx = Math.min(iw * 0.36, 308), ry = Math.min(ih * 0.35, 215);
              const angles = [-Math.PI / 2, Math.PI / 6 + 0.14, Math.PI * 5 / 6 - 0.14];
              const rotPhase = (t - scene.from) * 0.78;
              return <div style={{position: "relative", width: "100%", flex: 1, minHeight: ih}}>
                <svg width={iw} height={ih} style={{position: "absolute", inset: 0, overflow: "visible"}}>
                  <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke="rgba(235,109,89,0.16)" strokeWidth={14}/>
                  <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke={ACC.coral} strokeWidth={2.8} strokeDasharray="18 12" strokeDashoffset={-rotPhase * 86}/>
                  {[0, 1, 2].map(k => {
                    const ang = rotPhase * 1.5 + k * (Math.PI * 2 / 3);
                    return <circle key={k} cx={cx + Math.cos(ang) * rx} cy={cy + Math.sin(ang) * ry} r={6.5} fill={ACC.goldBright} style={{filter: "drop-shadow(0 0 8px rgba(246,223,170,0.85))"}}/>;
                  })}
                </svg>
                <div style={{position: "absolute", left: cx - 96, top: cy - 40, width: 192, height: 80}}>
                  <TactileSurface material="oxblood" radius={12} padding="0" blur={false} style={{height: "100%"}}>
                    <div style={{flex: 1, display: "grid", placeItems: "center", fontSize: 28, fontWeight: 900, color: "#FFF7F5", letterSpacing: 2}}>恶性循环</div>
                  </TactileSurface>
                </div>
                {cues.slice(0, 3).map((cue, i) => {
                  const ang = angles[i], nx = cx + Math.cos(ang) * rx, ny = cy + Math.sin(ang) * ry;
                  const nodeW = 278, nodeH = 84, cur = i === activeIdx, p = enter(t, cue.at, 0.30, EASE.out);
                  const nMat: SurfaceMaterial = cur ? "walnut" : "obsidian";
                  return <div key={i} style={{
                    position: "absolute", left: nx - nodeW / 2, top: ny - nodeH / 2, width: nodeW, height: nodeH,
                    opacity: p, transform: p < 0.995 ? `scale(${mix(0.92, 1, p).toFixed(4)})` : undefined,
                  }}>
                    <TactileSurface material={nMat} radius={14} padding="0 16px" blur={false} style={{height: "100%"}}>
                      <div style={{flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 10}}>
                        <span style={{fontSize: 17, fontWeight: 900, fontFamily: "monospace", color: cur ? ACC.goldBright : ACC.coralSoft}}>0{i + 1}</span>
                        <span style={{width: 1, height: 18, background: "rgba(255,248,236,0.22)"}}/>
                        <span style={{fontSize: fitFont(cue.text, 29, nodeW - 76, 22), fontWeight: 900, color: MATERIALS[nMat].ink}}>{cue.text}</span>
                      </div>
                    </TactileSurface>
                  </div>;
                })}
              </div>;
            })()}
          </TactileSurface>;
        })()}

        {/* ================================================================
            模块 4：精密材质对比拆解板 / 阶梯核查单（board）
           ================================================================ */}
        {scene.visual === "board" && (() => {
          if (scene.boardLayout === "steps") {
            return <div style={{flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 20}}>
              {cues.map((cue, i) => {
                if (t < cue.at - 0.04) return null;
                const p = enter(t, cue.at, 0.28, EASE.out), cur = i === activeIdx, isLast = i === cues.length - 1;
                const mat: SurfaceMaterial = isLast && cur ? "oxblood" : i % 2 === 0 ? "stone" : "walnut";
                return <div key={i} style={{
                  opacity: p,
                  transform: p < 0.995 ? `translate3d(${((1 - p) * (i % 2 === 0 ? -32 : 32)).toFixed(1)}px,0,0)` : undefined,
                }}>
                  <TactileSurface material={mat} radius={16} padding="24px 30px" blur={false}>
                    <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", gap: 18}}>
                      <div style={{display: "flex", alignItems: "center", gap: 20}}>
                        <div style={{
                          width: 52, height: 52, borderRadius: 12, flexShrink: 0,
                          ...(MATERIALS[mat].isLight ? RECESSED_LIGHT : RECESSED_WELL),
                          display: "grid", placeItems: "center", fontSize: 22, fontWeight: 900, fontFamily: "monospace",
                          color: MATERIALS[mat].isLight ? ACC.crimson : ACC.goldBright,
                        }}>0{i + 1}</div>
                        <div>
                          <div style={{fontSize: 18, fontWeight: 800, color: MATERIALS[mat].subInk, marginBottom: 4}}>{cue.label || "现场核验项"}</div>
                          <div style={{fontSize: fitFont(cue.text, 42, bw - 220, 28), fontWeight: 900, color: MATERIALS[mat].ink}}>{cue.text}</div>
                        </div>
                      </div>
                      <ArchIcon kind={isLast ? "alert" : "trend"} size={28} color={MATERIALS[mat].isLight ? ACC.crimson : ACC.goldBright}/>
                    </div>
                  </TactileSurface>
                </div>;
              })}
            </div>;
          }

          return <div style={{flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 22}}>
            {cues.slice(0, 2).map((cue, i) => {
              const isTruth = i === 1, p = enter(t, cue.at, 0.30, EASE.out);
              const arrowP = i === 0 && cues[1] ? enter(t, cues[1].at - 0.1, 0.28, EASE.out) : 0;
              const mat: SurfaceMaterial = isTruth ? "stone" : "obsidian";
              return <React.Fragment key={i}>
                <div style={{opacity: p, transform: p < 0.995 ? `translate3d(0,${((1 - p) * 22).toFixed(1)}px,0)` : undefined}}>
                  <TactileSurface material={mat} radius={18} padding="28px 34px" blur={!isTruth}>
                    <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14}}>
                      <span style={{
                        fontSize: 19, fontWeight: 900, letterSpacing: 1.4,
                        color: isTruth ? ACC.crimson : ACC.warmMute,
                      }}>{cue.label || (isTruth ? "底层真相" : "表层误区")}</span>
                      <ArchIcon kind={isTruth ? "check" : "cross"} size={28} color={isTruth ? "#2F7A5E" : ACC.coral}/>
                    </div>
                    <div>
                      {isTruth
                        ? <span style={{fontSize: fitFont(cue.text, 50, bw - 88, 32), fontWeight: 900, color: ACC.ivoryInk, lineHeight: 1.15}}>{cue.text}</span>
                        : <CoralStrike text={cue.text} t={t} at={cues[1]?.at ?? cue.at + 0.9} fontSize={fitFont(cue.text, 44, bw - 88, 28)} color={ACC.warmWhite}/>}
                    </div>
                  </TactileSurface>
                </div>
                {i === 0 && cues[1] && <div style={{display: "flex", alignItems: "center", justifyContent: "center", gap: 14, opacity: arrowP}}>
                  <BrassRule width={120}/>
                  <span style={{
                    padding: "6px 20px", borderRadius: 999,
                    background: "linear-gradient(180deg, rgba(28,26,24,0.88), rgba(16,15,14,0.86))",
                    border: "1px solid rgba(231,193,120,0.42)", color: ACC.goldBright, fontSize: 20, fontWeight: 900,
                  }}>穿透表象看本质 ↓</span>
                  <BrassRule width={120}/>
                </div>}
              </React.Fragment>;
            })}
          </div>;
        })()}

        {/* 无人物纯实景上的高定大字层 */}
        {!["footage", "card-stream", "chart", "board"].includes(scene.visual || "") && (
          <div style={{flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 20}}>
            {cues.map((cue, i) => {
              if (t < cue.at - 0.04) return null;
              const p = enter(t, cue.at, 0.28, EASE.out), cur = i === activeIdx;
              const mat: SurfaceMaterial = cur ? sceneMat : "obsidian";
              return <div key={i} style={{opacity: p, transform: p < 0.995 ? `translate3d(0,${((1 - p) * 20).toFixed(1)}px,0)` : undefined}}>
                <TactileSurface material={mat} radius={16} padding="20px 40px" blur={false}>
                  <span style={{fontSize: fitFont(cue.text, 52, bw - 100, 32), fontWeight: 900, color: MATERIALS[mat].ink}}>{cue.text}</span>
                </TactileSurface>
              </div>;
            })}
          </div>
        )}
      </div>
    </AbsoluteFill>;
  };

  // =========================================================================
  // 6. 全屏真人上的高定物理动效（双材质对决 / 压印朱砂章 / 精密黑曜石芯片）
  // =========================================================================
  const LiveOverlayGraphics: React.FC<{scene: EditorialScene; t: number}> = ({scene, t}) => {
    const s = st(scene);
    const inP = enter(t, s.start, 0.26, EASE.out);
    const outP = 1 - enter(t, s.end - 0.2, 0.2, EASE.exit);
    const vis = inP * outP;
    if (vis <= 0.001) return null;

    const cues = scene.items.map((item, i) => ({...item, at: s.items[i]}));
    const anchor = guidedAnchor(scene);
    const [bx, by, bw, bh] = guidedBoxes(G, scene, plan.meta.faceBox as [number, number, number, number] | undefined)[0];
    let activeIdx = 0;
    cues.forEach((c, i) => { if (t >= c.at - 0.05) activeIdx = i; });

    // 顶部速报条（片头主标题在场时自动让位）
    if (scene.visual === "ticker" && anchor === "top") {
      if (plan.meta.intro && t >= plan.meta.intro.from - 0.1 && t < plan.meta.intro.to + 0.05) return null;
      const c = cues[activeIdx] || cues[0];
      return <div style={{position: "absolute", left: bx, top: by, width: bw, height: bh, zIndex: 34, pointerEvents: "none", display: "flex", alignItems: "center", justifyContent: "center", opacity: vis}}>
        <TactileSurface material="obsidian" radius={14} padding="14px 30px" blur={false}>
          <div style={{display: "flex", alignItems: "center", gap: 14}}>
            {scene.chapter && <span style={{fontSize: 19, fontWeight: 900, color: ACC.goldBright}}>{scene.chapter}</span>}
            {scene.chapter && <span style={{width: 1, height: 18, background: "rgba(255,248,236,0.22)"}}/>}
            <span style={{fontSize: fitFont(c?.text || "", 38, 680, 26), fontWeight: 900, color: ACC.warmWhite}}>{c?.text}</span>
          </div>
        </TactileSurface>
      </div>;
    }

    // 左右双材质对决（左：黑曜石红线划掉 / 右：暖石棉纸深墨真相）
    if (scene.visual === "parallel") {
      const cardW = 460;
      return <div style={{position: "absolute", left: 56, top: by, width: 968, height: bh, zIndex: 34, pointerEvents: "none", display: "flex", alignItems: "center", justifyContent: "center", gap: 22, opacity: vis}}>
        {cues.slice(0, 2).map((cue, i) => {
          const isR = i === 1, p = enter(t, cue.at, 0.28, EASE.out);
          const mat: SurfaceMaterial = isR ? "stone" : "obsidian";
          return <div key={i} style={{
            width: cardW, opacity: p,
            transform: p < 0.995 ? `translate3d(${((1 - p) * (isR ? 26 : -26)).toFixed(1)}px,0,0)` : undefined,
          }}>
            <TactileSurface material={mat} radius={16} padding="18px 24px" blur={!isR}>
              <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10}}>
                <span style={{fontSize: 18, fontWeight: 900, color: isR ? ACC.crimson : ACC.warmMute}}>{cue.label || (isR ? "底层规律" : "常见误区")}</span>
                <ArchIcon kind={isR ? "check" : "cross"} size={24} color={isR ? "#2F7A5E" : ACC.coral}/>
              </div>
              <div>
                {isR
                  ? <span style={{fontSize: fitFont(cue.text, 38, cardW - 56, 26), fontWeight: 900, color: ACC.ivoryInk}}>{cue.text}</span>
                  : <CoralStrike text={cue.text} t={t} at={cues[1]?.at ?? cue.at + 0.7} fontSize={fitFont(cue.text, 34, cardW - 56, 24)} color={ACC.warmWhite}/>}
              </div>
            </TactileSurface>
          </div>;
        })}
      </div>;
    }

    // 压印朱砂火漆重击章（带安全区阻尼震动）
    if (scene.visual === "stamp") {
      const c = cues[0], at = c?.at ?? s.start;
      const shake = t >= at && t < at + 0.26 ? Math.sin((t - at) * 70) * (1 - (t - at) / 0.26) * 7 : 0;
      return <div style={{
        position: "absolute", left: bx, top: by, width: bw, height: bh, zIndex: 34, pointerEvents: "none",
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14,
        opacity: enter(t, at, 0.08) * outP,
        transform: Math.abs(shake) > 0.1 ? `translate3d(${shake.toFixed(1)}px,0,0)` : undefined,
      }}>
        <LacquerSeal text={c?.text || ""} t={t} at={at} fontSize={fitFont(c?.text || "", 48, bw - 160, 32)} rotateDeg={-2.5}/>
        {cues[1] && t >= cues[1].at - 0.04 && <div style={{opacity: enter(t, cues[1].at, 0.20)}}>
          <TactileSurface material="obsidian" radius={10} padding="8px 26px" blur={false}>
            <span style={{fontSize: 26, fontWeight: 900, color: ACC.goldBright}}>{cues[1].text}</span>
          </TactileSurface>
        </div>}
      </div>;
    }

    // 精密物理标签列（零倾斜卡通贴纸！）
    if (scene.visual === "tags") {
      return <div style={{position: "absolute", left: bx, top: by, width: bw, height: bh, zIndex: 34, pointerEvents: "none", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, opacity: vis}}>
        {scene.title && <span style={{fontSize: 20, fontWeight: 900, color: ACC.goldBright, letterSpacing: 2, textShadow: "0 2px 10px rgba(0,0,0,0.8)"}}>— {scene.title} —</span>}
        <div style={{display: "flex", justifyContent: "center", gap: 14, width: "100%"}}>
          {cues.map((cue, i) => {
            const p = enter(t, cue.at, 0.26, EASE.out), cur = i === activeIdx;
            if (t < cue.at - 0.04) return null;
            const mat: SurfaceMaterial = cur ? "walnut" : "obsidian";
            return <div key={i} style={{opacity: p, transform: p < 0.995 ? `translate3d(0,${((1 - p) * 16).toFixed(1)}px,0)` : undefined}}>
              <TactileSurface material={mat} radius={12} padding="14px 22px" blur={false}>
                <div style={{display: "flex", alignItems: "center", gap: 10}}>
                  <span style={{fontSize: 16, fontWeight: 900, fontFamily: "monospace", color: cur ? ACC.goldBright : ACC.coralSoft}}>0{i + 1}</span>
                  <span style={{fontSize: 28, fontWeight: 900, color: MATERIALS[mat].ink}}>{cue.text}</span>
                </div>
              </TactileSurface>
            </div>;
          })}
        </div>
      </div>;
    }

    // 精密因果连锁链（黑曜石 → 暖石棉纸 → 深漆朱砂）
    if (scene.visual === "combo") {
      return <div style={{position: "absolute", left: bx, top: by, width: bw, height: bh, zIndex: 34, pointerEvents: "none", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, opacity: vis}}>
        {scene.title && <span style={{fontSize: 20, fontWeight: 900, color: ACC.goldBright, letterSpacing: 2, textShadow: "0 2px 10px rgba(0,0,0,0.8)"}}>— {scene.title} —</span>}
        <div style={{display: "flex", alignItems: "center", justifyContent: "center", gap: 12, width: "100%"}}>
          {cues.map((cue, i) => {
            if (t < cue.at - 0.04) return null;
            const p = enter(t, cue.at, 0.28, EASE.out), cur = i === activeIdx, isLast = i === cues.length - 1;
            const mat: SurfaceMaterial = isLast ? "oxblood" : cur ? "stone" : "obsidian";
            return <React.Fragment key={i}>
              {i > 0 && <span style={{fontSize: 26, fontWeight: 900, color: ACC.gold}}>→</span>}
              <div style={{opacity: p, transform: p < 0.995 ? `translate3d(0,${((1 - p) * 16).toFixed(1)}px,0)` : undefined}}>
                <TactileSurface material={mat} radius={12} padding="13px 22px" blur={false}>
                  <span style={{fontSize: 30, fontWeight: 900, color: MATERIALS[mat].ink, whiteSpace: "nowrap"}}>{cue.text}</span>
                </TactileSurface>
              </div>
            </React.Fragment>;
          })}
        </div>
      </div>;
    }

    // callout / kinetic：高定收尾卡（深松烟绿 / 拉丝胡桃铜 + 矢量盾牌徽标）
    const mainCue = cues[0], subCue = cues[1];
    const isCallout = scene.visual === "callout";
    const mat: SurfaceMaterial = isCallout ? "moss" : "walnut";
    return <div style={{position: "absolute", left: bx, top: by, width: bw, height: bh, zIndex: 34, pointerEvents: "none", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, opacity: vis}}>
      <TactileSurface material={mat} radius={18} padding="20px 36px" blur={false}>
        <div style={{display: "flex", flexDirection: "column", alignItems: "center", gap: 10}}>
          {scene.title && <div style={{display: "flex", alignItems: "center", gap: 8}}>
            <ArchIcon kind={isCallout ? "shield" : "trend"} size={22} color={isCallout ? ACC.jadeSoft : ACC.goldBright}/>
            <span style={{fontSize: 20, fontWeight: 900, color: isCallout ? ACC.jadeSoft : ACC.goldBright, letterSpacing: 1.6}}>{scene.title}</span>
          </div>}
          {mainCue && <div style={{fontSize: fitFont(mainCue.text, 44, 800, 30), fontWeight: 900, color: MATERIALS[mat].ink}}>{mainCue.text}</div>}
          {subCue && t >= subCue.at - 0.04 && <div style={{fontSize: 26, fontWeight: 800, color: MATERIALS[mat].subInk, opacity: enter(t, subCue.at, 0.22)}}>{subCue.text}</div>}
        </div>
      </TactileSurface>
    </div>;
  };

  // =========================================================================
  // 7. 无框电影感片头主标题 + 烟熏黑曜石精工引导关注动画
  // =========================================================================
  const CinemaIntro: React.FC<{t: number}> = ({t}) => {
    const intro = plan.meta.intro;
    if (!intro || t < intro.from - 0.05 || t > intro.to + 0.3) return null;
    const inP = enter(t, intro.from, 0.32, EASE.out);
    const outP = 1 - enter(t, intro.to - 0.24, 0.24, EASE.exit);
    const op = inP * outP;
    if (op <= 0.001) return null;
    const lineW = Math.round(enter(t, intro.from + 0.08, 0.36, EASE.out) * 340);

    return <div style={{
      position: "absolute", left: 56, top: 176, width: 968, zIndex: 36, pointerEvents: "none",
      display: "flex", flexDirection: "column", alignItems: "center", gap: 14, opacity: op,
      transform: inP < 0.995 ? `translate3d(0,${((1 - inP) * -20).toFixed(1)}px,0)` : undefined,
    }}>
      {intro.badge && <div style={{
        padding: "7px 26px", borderRadius: 999,
        background: "linear-gradient(180deg, rgba(26,24,22,0.84), rgba(14,13,12,0.80))",
        border: "1px solid rgba(231, 193, 120, 0.42)",
        boxShadow: "0 8px 22px rgba(0,0,0,0.44), inset 0 1px 0 rgba(255,250,242,0.22)",
        color: ACC.goldBright, fontSize: 21, fontWeight: 900, letterSpacing: 2,
      }}>{intro.badge}</div>}
      <div style={{
        fontSize: 78, fontWeight: 900, color: "#FFFBF2", lineHeight: 1.08, letterSpacing: 3,
        textShadow: "0 8px 28px rgba(6,5,4,0.82), 0 2px 6px rgba(0,0,0,0.75)",
      }}>{intro.headline}</div>
      <BrassRule width={lineW}/>
      {intro.subline && <TactileSurface material="obsidian" radius={10} padding="9px 28px" blur={false}>
        <span style={{fontSize: 32, fontWeight: 900, color: ACC.goldBright, letterSpacing: 1.4}}>{intro.subline}</span>
      </TactileSurface>}
    </div>;
  };

  const CinemaFollowCta: React.FC<{t: number}> = ({t}) => {
    const cta = plan.meta.followCta;
    if (!cta || t < cta.from - 0.05 || t > cta.to + 0.3) return null;
    const inP = enter(t, cta.from, 0.32, EASE.out);
    const outP = 1 - enter(t, cta.to - 0.24, 0.24, EASE.exit);
    const op = inP * outP;
    if (op <= 0.001) return null;
    const clickAt = cta.clickAt, clicked = t >= clickAt;
    const approach = enter(t, clickAt - 0.56, 0.44, EASE.out);
    const press = interpolate(t, [clickAt - 0.09, clickAt, clickAt + 0.11], [0, 1, 0], CLAMP);
    const cursorOut = 1 - enter(t, clickAt + 0.32, 0.28, EASE.out);
    const burst = enter(t, clickAt, 0.42, EASE.out);
    const btnScale = 1 - press * 0.12 + (clicked ? Math.sin(Math.min(1, (t - clickAt) / 0.22) * Math.PI) * 0.09 : 0);

    return <div style={{
      position: "absolute", left: 56, top: 1234, width: 968, zIndex: 38, pointerEvents: "none",
      display: "flex", justifyContent: "center", opacity: op,
      transform: inP < 0.995 ? `translate3d(0,${((1 - inP) * 20).toFixed(1)}px,0)` : undefined,
    }}>
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between", gap: 22,
        borderRadius: 999, padding: "12px 18px 12px 14px", minWidth: 668,
        background: "linear-gradient(180deg, rgba(28, 26, 24, 0.88) 0%, rgba(16, 15, 14, 0.86) 100%)",
        border: `1px solid ${clicked ? "rgba(150, 232, 202, 0.48)" : "rgba(231, 193, 120, 0.36)"}`,
        boxShadow: "0 4px 12px rgba(0,0,0,0.4), 0 18px 40px rgba(0,0,0,0.52), inset 0 1px 0 rgba(255,250,242,0.22)",
      }}>
        <div style={{display: "flex", alignItems: "center", gap: 14}}>
          <div style={{
            width: 52, height: 52, borderRadius: "50%",
            background: "linear-gradient(145deg, #E7C178, #B5843E)", color: ACC.ivoryInk,
            display: "grid", placeItems: "center", fontSize: 25, fontWeight: 900,
          }}>{cta.name.slice(0, 1)}</div>
          <div>
            <div style={{fontSize: 25, fontWeight: 900, color: ACC.warmWhite}}>{cta.name}</div>
            {cta.sub && <div style={{fontSize: 18, fontWeight: 700, color: ACC.warmMute, marginTop: 2}}>{cta.sub}</div>}
          </div>
        </div>
        <div style={{position: "relative"}}>
          {burst > 0.01 && burst < 0.99 && [0, 45, 90, 135, 180, 225, 270, 315].map(deg => {
            const rad = deg * Math.PI / 180, dist = 34 + burst * 34;
            return <div key={deg} style={{position: "absolute", left: "50%", top: "50%", width: 10, height: 3, borderRadius: 99, background: deg % 90 === 0 ? ACC.goldBright : ACC.jadeSoft, opacity: 1 - burst, transform: `translate(-50%,-50%) translate3d(${Math.cos(rad) * dist}px,${Math.sin(rad) * dist}px,0) rotate(${deg}deg)`}}/>;
          })}
          <div style={{
            padding: "10px 26px", borderRadius: 999, fontSize: 22, fontWeight: 900, whiteSpace: "nowrap",
            background: clicked
              ? "linear-gradient(180deg, #3A8D6E, #245E49)"
              : "linear-gradient(180deg, #C9382E, #8E221B)",
            color: "#FFFBF2", border: "1px solid rgba(255,250,242,0.34)",
            boxShadow: "0 6px 18px rgba(0,0,0,0.38), inset 0 1px 0 rgba(255,255,255,0.28)",
            transform: `scale(${btnScale.toFixed(4)})`,
          }}>{clicked ? (cta.doneText || "✓ 已关注") : (cta.buttonText || "+ 关注")}</div>
          {approach > 0.01 && cursorOut > 0.01 && <svg width={40} height={40} viewBox="0 0 36 36" style={{
            position: "absolute", right: -10, bottom: -22, opacity: approach * cursorOut,
            transform: `translate3d(${mix(42, 0, approach)}px,${mix(36, press * 5, approach)}px,0) scale(${1 - press * 0.12})`,
          }}>
            <path d="M6 4 L28 16 L18 19 L14 29 Z" fill="#FFFBF2" stroke="#1C1A17" strokeWidth={2.5} strokeLinejoin="round"/>
          </svg>}
        </div>
      </div>
    </div>;
  };

  // =========================================================================
  // 8. 底部居中烟熏黑曜石字幕条 + 实时律动四柱声波（轨道 A 签名式字幕！）
  // =========================================================================
  const chunk = new RegExp(`.{1,${G.subtitle.maxChars}}`, "gu");
  const captions = plan.captions.flatMap(c => {
    const text = cleanCaption(c.text), parts = text.match(chunk) || [];
    let cursor = c.start;
    return parts.map((part, i) => {
      const start = cursor;
      const end = i === parts.length - 1 ? c.end : cursor + (c.end - c.start) * part.length / text.length;
      cursor = end;
      return {text: part.trim(), start, end, key: c.key && part.includes(c.key) ? c.key : undefined};
    });
  });

  const CinemaSubtitle: React.FC<{t: number; frame: number}> = ({t, frame}) => {
    const cue = captions.find(c => t >= c.start && t < c.end);
    if (!cue) return null;
    const p = enter(t, cue.start, 0.12, EASE.out);
    const k = cue.key ? cue.text.indexOf(cue.key) : -1;
    const sub = plan.meta.subtitle || G.subtitle;
    const barFactors = [0.58, 1.0, 0.78, 0.48];

    return <div data-layout="subtitle" style={{
      position: "absolute", left: sub.x, top: sub.y, width: sub.width, zIndex: 44,
      display: "flex", justifyContent: "center", opacity: p,
    }}>
      <div style={{
        display: "inline-flex", alignItems: "center", gap: 16,
        padding: "11px 30px 12px 22px", borderRadius: 999,
        background: "linear-gradient(180deg, rgba(22, 20, 19, 0.86) 0%, rgba(13, 12, 11, 0.84) 100%)",
        border: "1px solid rgba(255, 248, 236, 0.16)",
        boxShadow: "0 2px 8px rgba(0,0,0,0.34), 0 14px 32px rgba(0,0,0,0.48), inset 0 1px 0 rgba(255,250,242,0.20), inset 0 -1px 0 rgba(0,0,0,0.55)",
      }}>
        {/* 左侧扬声器 + 4 柱动态声波 */}
        <div style={{display: "flex", alignItems: "center", gap: 7, flexShrink: 0}}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path d="M4 9.5 H8 L13.5 5 V19 L8 14.5 H4 Z" fill={ACC.goldBright} fillOpacity={0.92}/>
          </svg>
          <div style={{display: "flex", alignItems: "center", gap: 3, height: 22}}>
            {barFactors.map((bf, i) => {
              const wave = 0.28 + 0.72 * Math.abs(Math.sin(frame * 0.36 + i * 1.18));
              const h = Math.max(5, Math.min(21, 5 + bf * wave * 16));
              return <div key={i} style={{width: 3.5, height: h, borderRadius: 2, background: ACC.goldBright}}/>;
            })}
          </div>
        </div>

        <div style={{
          fontSize: 46, lineHeight: 1.24, whiteSpace: "nowrap", fontWeight: 900,
          fontFamily: plan.meta.font ? '"Puhui",sans-serif' : UI_FONT,
          color: ACC.warmWhite, letterSpacing: "0.02em",
          textShadow: "0 2px 6px rgba(0,0,0,0.48)",
        }}>
          {k < 0 ? cue.text : <>
            {cue.text.slice(0, k)}
            <span style={{color: ACC.goldBright}}>{cue.key}</span>
            {cue.text.slice(k + cue.key!.length)}
          </>}
        </div>
      </div>
    </div>;
  };

  // =========================================================================
  // 9. 主合成时间轴
  // =========================================================================
  const Video: React.FC = () => {
    useLocalFont(mediaFile(plan.meta.font || "fonts/AlibabaPuHuiTi-Black.woff2"));
    const frame = useCurrentFrame(), {fps} = useVideoConfig(), t = frame / fps;
    const activeScene = scenes.find(sc => t >= sc.from && t < sc.to);
    const nonOverlayScenes = scenes.map((sc, idx) => ({sc, idx})).filter(({sc}) => !sc.overlay && t >= sc.from - 0.10 && t < sc.to + 0.24);

    return <AbsoluteFill data-review-canvas style={{background: "#0D0C0B", fontFamily: '"Puhui","PingFang SC",sans-serif', fontWeight: 900, color: ACC.warmWhite}}>
      {/* 1. 全幅动态实景铺底（中性电影炭黑控光，零蓝色滤镜） */}
      {nonOverlayScenes.map(({sc, idx}) => <CinemaSceneBackdrop key={`bg-${sc.from}`} scene={sc} idx={idx} t={t}/>)}

      {/* 2. 中景精密物理舞台（抠像三明治 / 无人物全画幅 B-roll / 竖向小窗配合） */}
      {nonOverlayScenes.map(({sc}) => {
        const s = st(sc);
        return <CountCtx.Provider key={`mid-${sc.from}`} value={s.countDeadline}>
          {sc.pip === "cutout" ? <CutoutSandwichMidground scene={sc} t={t}/> : <CinemaMainStage scene={sc} t={t}/>}
        </CountCtx.Provider>;
      })}

      {/* 3. 主播层（全屏 / Apple Vision 透明抠像 / 竖向无裁头黄金小窗 / 纯B-roll隐藏） */}
      <CinemaPresenter t={t} activeScene={activeScene}/>

      {/* 4. 全屏真人精密物理前景动效 */}
      {scenes.filter(sc => sc.overlay && t >= sc.from - 0.08 && t < st(sc).end + 0.1).map(sc => {
        const s = st(sc);
        return <CountCtx.Provider key={`ov-${sc.from}`} value={s.countDeadline}>
          <LiveOverlayGraphics scene={sc} t={t}/>
        </CountCtx.Provider>;
      })}

      {/* 5. 顶部对称黑曜石章节进度胶囊 & 无框片头 & 引导关注 */}
      <TopChapterCapsule t={t} activeScene={activeScene}/>
      <CinemaIntro t={t}/>
      <CinemaFollowCta t={t}/>

      {/* 6. 底部居中烟熏黑曜石声波字幕条 */}
      <CinemaSubtitle t={t} frame={frame}/>
    </AbsoluteFill>;
  };

  const SafeVideo: React.FC = () => {
    const face = plan.meta.faceBox || G.faceBox;
    return <AbsoluteFill>
      <Video/>
      {G.platform.map(([x, y, w, h], i) => <div key={i} style={{position: "absolute", left: x, top: y, width: w, height: h, background: "rgba(201,56,46,0.22)"}}/>)}
      <div style={{position: "absolute", left: G.safe[0], top: G.safe[1], width: G.safe[2], height: G.safe[3], border: "2px dashed #5CD3AC"}}/>
      <div style={{position: "absolute", left: face[0], top: face[1], width: face[2], height: face[3], border: "2px dashed #E7C178"}}/>
    </AbsoluteFill>;
  };

  return {Video, SafeVideo};
}
