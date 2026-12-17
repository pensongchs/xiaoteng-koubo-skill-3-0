import React from "react";
import {AbsoluteFill, Img, cancelRender, continueRender, delayRender, interpolate, useCurrentFrame, useVideoConfig} from "remotion";
import {samplePresenter} from "./presenterTimeline";
import {DUR, SMOOTH, geomFor, guidedAnchor, guidedBoxes, negative, numberOf, planTiming} from "./rules.mjs";
import {CLAMP, EASE, UI_FONT, enter, mix} from "./design";
import {footageTransform} from "./GuidedGraphics";
import {CountCtx, CountText} from "./ornaments";
import type {EditorialPlan, EditorialScene} from "./EditorialRenderer";

const xlFonts = new Map<string, Promise<void>>();
function useLocalFont(url: string) {
  const [handle] = React.useState(() => delayRender("加载本地中文字体"));
  React.useEffect(() => {
    if (!xlFonts.has(url)) {
      xlFonts.set(url, new FontFace("Puhui", `url(${url})`, {weight: "100 900"}).load().then(font => { document.fonts.add(font); }));
    }
    xlFonts.get(url)!.then(() => continueRender(handle)).catch(cancelRender);
    return () => continueRender(handle);
  }, [url, handle]);
}

// =========================================================================
// 小Lin说 财经科普视觉体系（暖白纸面 + 报刊网格 + 荧光笔高亮 + 朱红批注 + 精准节奏）
// =========================================================================
const XL = {
  paper: "#F6F2EA",
  paperAlt: "#EFEAE0",
  card: "#FFFFFF",
  cardMuted: "#F3EFE7",
  ink: "#18181B",
  inkSoft: "#57534E",
  inkMuted: "#78716C",
  border: "#18181B",
  borderSoft: "#DDD6C8",
  red: "#DC2626",
  redSoft: "#FEE2E2",
  navy: "#1D4ED8",
  navyDeep: "#1E3A8A",
  navySoft: "#DBEAFE",
  teal: "#0D9488",
  tealSoft: "#CCFBF1",
  amber: "#D97706",
  amberSoft: "#FEF3C7",
  yellow: "#FDE047",
  yellowSoft: "#FEF9C3",
};

const fitFont = (text: string, maxPx: number, availW: number, minPx = 22) => {
  const w = [...String(text || "")].reduce((s, c) => s + (/[0-9A-Za-z.%:/-]/.test(c) ? 0.6 : /\s/.test(c) ? 0.3 : 1.02), 0);
  return Math.max(minPx, Math.min(maxPx, Math.floor(availW / Math.max(1, w))));
};

const cleanCaption = (s: string) => s.replace(/[\p{P}\p{S}]+/gu, " ").replace(/\s+/g, " ").trim();

// 经典小Lin说荧光笔横扫高亮组件
const HighlighterText: React.FC<{
  text: string; t: number; at: number; color?: string; fontSize: number; textColor?: string; style?: React.CSSProperties;
}> = ({text, t, at, color = XL.yellow, fontSize, textColor = XL.ink, style}) => {
  const sweep = enter(t, at + 0.08, 0.36, EASE.out);
  return <span style={{position: "relative", display: "inline-block", fontSize, fontWeight: 900, color: textColor, lineHeight: 1.15, padding: "0 8px", ...style}}>
    <span style={{
      position: "absolute", left: 0, right: 0, bottom: "6%", height: "44%", borderRadius: 6,
      background: color, transformOrigin: "0 50%", transform: `scaleX(${sweep})`, zIndex: 0,
    }}/>
    <span style={{position: "relative", zIndex: 1}}>{text}</span>
  </span>;
};

// 红色记号笔划掉动效
const StrikeText: React.FC<{
  text: string; t: number; at: number; fontSize: number; color?: string;
}> = ({text, t, at, fontSize, color = XL.inkSoft}) => {
  const p = enter(t, at + 0.14, 0.32, EASE.move);
  return <span style={{position: "relative", display: "inline-block", fontSize, fontWeight: 900, color, lineHeight: 1.15}}>
    {text}
    <span style={{
      position: "absolute", left: -6, right: -6, top: "50%", height: 5, borderRadius: 99,
      background: XL.red, transformOrigin: "0 50%", transform: `rotate(-1.5deg) scaleX(${p})`,
    }}/>
  </span>;
};

// 纸面点阵白板底图（明亮通透，零视觉疲劳）
const PaperCanvas: React.FC<{opacity: number; progress: number; brandLabel?: string}> = ({opacity, progress, brandLabel}) => {
  if (opacity <= 0.001) return null;
  return <AbsoluteFill style={{
    opacity,
    backgroundColor: XL.paper,
    backgroundImage: `radial-gradient(rgba(24,24,27,0.085) 1.5px, transparent 1.5px), radial-gradient(900px 900px at 50% 35%, rgba(255,255,255,0.72), rgba(239,234,224,0.65) 100%)`,
    backgroundSize: "28px 28px, 100% 100%",
  }}>
    {/* 顶部极简报刊进度细条 */}
    <div style={{position: "absolute", left: 56, right: 56, top: 146, display: "flex", alignItems: "center", justifyContent: "space-between", opacity: 0.72}}>
      <div style={{display: "flex", alignItems: "center", gap: 8, fontSize: 16, fontWeight: 800, color: XL.inkMuted, letterSpacing: 1.5}}>
        <span style={{width: 8, height: 8, borderRadius: 2, background: XL.red}}/>
        {brandLabel || "财经房产观察 · 深度拆解"}
      </div>
      <div style={{width: 140, height: 5, borderRadius: 99, background: "#E2DBD0", overflow: "hidden"}}>
        <div style={{width: `${Math.round(Math.max(0.04, Math.min(1, progress)) * 100)}%`, height: "100%", background: XL.red, borderRadius: 99}}/>
      </div>
    </div>
  </AbsoluteFill>;
};

export function createXiaoLinRenderer(plan: EditorialPlan, assetBase: string, sourceFrameBase: string) {
  const G = geomFor(plan.meta.aspect, "xiaolin");
  const W = G.W, H = G.H, CANVAS: [number, number] = [W, H];
  const isPort = G.aspect === "9:16";
  const mediaFile = (file: string) => `${assetBase}/${file.split("/").map(encodeURIComponent).join("/")}`;
  const frameSource = (asset: string, time: number) =>
    `${sourceFrameBase}?asset=${encodeURIComponent(asset)}&frame=${Math.max(0, Math.round(time * plan.meta.fps))}`;

  const scenes = plan.scenes;
  const timing = planTiming({...plan, meta: {...plan.meta, style: "xiaolin"}} as EditorialPlan);
  const presenterChanges = timing.changes;
  const ST = new Map(timing.scenes.map(s => [s.scene as EditorialScene, s]));
  const st = (scene: EditorialScene) => ST.get(scene)!;

  const Photo: React.FC<{image?: string; crop?: string; style?: React.CSSProperties}> = ({image, crop, style}) =>
    image ? <Img src={mediaFile(image)} style={{width: "100%", height: "100%", objectFit: "cover", objectPosition: crop || "50% 50%", ...style}}/> :
      <div style={{width: "100%", height: "100%", background: XL.paperAlt, ...style}}/>;

  const Media: React.FC<{image?: string; video?: string; from: number; videoStart?: number; t: number; crop?: string}> = ({image, video, from, videoStart = 0, t, crop}) => {
    if (!video) return <Photo image={image} crop={crop}/>;
    return <Img src={frameSource(video, Math.max(0, t - from) + videoStart)} style={{width: "100%", height: "100%", objectFit: "cover", objectPosition: crop || "50% 50%"}}/>;
  };

  // 小Lin说招牌利落推镜：只在真人全屏遇到重点金句/印章时果断微推（1.0 -> 1.075），增强口播节奏感
  const liveCamera = (t: number, fullWeight: number) => {
    if (fullWeight <= 0.01) return {scale: 1, dy: 0};
    let punch = 0;
    for (const sc of scenes) {
      if (!sc.overlay) continue;
      const s = st(sc);
      const strong = sc.visual === "stamp" || sc.visual === "kinetic" || sc.visual === "ticker";
      const a = SMOOTH((t - (s.start - 0.06)) / (strong ? 0.24 : 0.38));
      const b = 1 - SMOOTH((t - (s.end - 0.28)) / 0.34);
      const w = Math.max(0, Math.min(a, b));
      punch = Math.max(punch, (strong ? 0.072 : 0.036) * w);
    }
    const breathe = 1.01 + Math.sin(t * 0.5) * 0.008;
    return {scale: mix(1, breathe + punch, fullWeight), dy: Math.sin(t * 0.35) * 3 * fullWeight};
  };

  // 干净无花哨边框的人物窗（白边框 + 自然纸面阴影，拒绝油腻旋转金圈）
  const XiaoLinPresenter: React.FC<{t: number}> = ({t}) => {
    const state = samplePresenter(presenterChanges, t, CANVAS);
    const [left, top, width, height, radius] = state.box;
    const areaRatio = (width * height) / (W * H);
    const docked = interpolate(areaRatio, [0.42, 0.92], [1, 0], CLAMP);
    const cam = liveCamera(t, 1 - docked);
    const baseScale = Math.max(width / W, height / H);
    const effScale = baseScale * cam.scale;
    const faceCenterY = plan.meta.faceCenterY ?? 0.40;
    const videoX = (width - W * effScale) * 0.5;
    const rawVideoY = height * 0.45 - H * effScale * faceCenterY + cam.dy;
    const videoY = Math.max(height - H * effScale, Math.min(0, rawVideoY));

    return <div data-layout={docked > 0.2 ? "presenter" : "presenter-full"} style={{
      position: "absolute", left: 0, top: 0, width, height, zIndex: 25,
      transform: `translate3d(${left}px,${top}px,0)`, opacity: state.opacity,
      borderRadius: radius,
      border: docked > 0.05 ? `${Math.round(5 * docked)}px solid #FFFFFF` : undefined,
      boxSizing: "border-box",
      boxShadow: docked > 0.05
        ? `0 ${20 * docked}px ${44 * docked}px -10px rgba(24,24,27,${0.26 * docked}), 0 0 0 ${1.5 * docked}px rgba(24,24,27,${0.12 * docked})`
        : undefined,
      overflow: "hidden",
      background: "#18181B",
    }}>
      {state.opacity > 0.001 && <Img src={frameSource("source", t)} style={{
        position: "absolute", left: 0, top: 0, width: W, height: H, objectFit: "cover",
        transformOrigin: "0 0", transform: `translate3d(${videoX}px,${videoY}px,0) scale(${effScale})`,
      }}/>}
      {/* 全屏口播底部极轻压暗，托出纯白字幕 */}
      {docked < 0.15 && isPort && <div style={{
        position: "absolute", left: 0, right: 0, bottom: 0, height: 520, pointerEvents: "none",
        opacity: 1 - docked * 6,
        background: "linear-gradient(180deg, transparent 0%, rgba(16,16,20,0.44) 68%, rgba(16,16,20,0.68) 100%)",
      }}/>}
    </div>;
  };

  // =========================================================================
  // 1. 报刊杂志风片头主标题（居中落于人物头顶留白区，暖白硬卡 + 朱红立体投影 + 荧光笔划过）
  // =========================================================================
  const MagazineIntro: React.FC<{t: number}> = ({t}) => {
    const intro = plan.meta.intro;
    if (!intro || t < intro.from - 0.05 || t > intro.to + 0.35) return null;
    const inP = enter(t, intro.from, 0.38, EASE.back);
    const outP = 1 - interpolate(t, [intro.to - 0.28, intro.to], [0, 1], {...CLAMP, easing: EASE.exit});
    const op = inP * outP;
    if (op <= 0.001) return null;

    return <div style={{
      position: "absolute", left: 56, top: 186, width: 968, zIndex: 35, pointerEvents: "none",
      display: "flex", flexDirection: "column", alignItems: "center",
      opacity: op, transform: `translate3d(0,${(1 - inP) * -28 + (1 - outP) * -20}px,0) scale(${mix(0.92, 1, inP)})`,
    }}>
      <div style={{
        position: "relative", background: XL.card, borderRadius: 20, padding: "20px 38px 24px",
        border: `3px solid ${XL.border}`,
        boxShadow: `9px 9px 0 ${XL.red}, 0 20px 44px rgba(0,0,0,0.28)`,
        display: "flex", flexDirection: "column", alignItems: "center", gap: 10, maxWidth: 880,
      }}>
        {intro.badge && <div style={{
          position: "absolute", top: -20, background: XL.red, color: "#FFFFFF",
          padding: "5px 20px", borderRadius: 99, fontSize: 22, fontWeight: 900, letterSpacing: 2,
          border: `2.5px solid ${XL.border}`, boxShadow: "0 4px 12px rgba(220,38,38,0.3)",
        }}>
          {intro.badge}
        </div>}
        <div style={{fontSize: 70, fontWeight: 900, color: XL.ink, lineHeight: 1.12, letterSpacing: 1, marginTop: 8}}>
          {intro.headline}
        </div>
        {intro.subline && <HighlighterText text={intro.subline} t={t} at={intro.from + 0.24} fontSize={34} color={XL.yellow}/>}
      </div>
    </div>;
  };

  // =========================================================================
  // 2. 报刊卡片风引导关注互动（白底硬边框 + 朱红关注按钮 + 指针滑入点击 + 烟花绽放 + 翡绿已关注）
  // =========================================================================
  const EditorialFollowCta: React.FC<{t: number}> = ({t}) => {
    const cta = plan.meta.followCta;
    if (!cta || t < cta.from - 0.05 || t > cta.to + 0.35) return null;
    const inP = enter(t, cta.from, 0.38, EASE.back);
    const outP = 1 - interpolate(t, [cta.to - 0.28, cta.to], [0, 1], {...CLAMP, easing: EASE.exit});
    const op = inP * outP;
    if (op <= 0.001) return null;

    const clickAt = cta.clickAt;
    const clicked = t >= clickAt;
    const approach = enter(t, clickAt - 0.62, 0.5, EASE.out);
    const press = interpolate(t, [clickAt - 0.1, clickAt, clickAt + 0.12], [0, 1, 0], CLAMP);
    const cursorOut = 1 - enter(t, clickAt + 0.34, 0.32, EASE.out);
    const burst = enter(t, clickAt, 0.48, EASE.out);
    const btnScale = 1 - press * 0.14 + (clicked ? Math.sin(Math.min(1, (t - clickAt) / 0.26) * Math.PI) * 0.1 : 0);

    return <div style={{
      position: "absolute", left: 56, top: 1236, width: 968, zIndex: 36, pointerEvents: "none",
      display: "flex", justifyContent: "center",
      opacity: op, transform: `translate3d(0,${(1 - inP) * 28 + (1 - outP) * 18}px,0) scale(${mix(0.92, 1, inP)})`,
    }}>
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between", gap: 22,
        background: XL.card, borderRadius: 999, padding: "14px 20px 14px 16px", minWidth: 670,
        border: `2.5px solid ${XL.border}`,
        boxShadow: `0 16px 36px rgba(0,0,0,0.34), 6px 6px 0 ${clicked ? XL.teal : XL.yellow}`,
      }}>
        <div style={{display: "flex", alignItems: "center", gap: 14}}>
          <div style={{
            width: 56, height: 56, borderRadius: "50%", background: XL.ink, color: XL.yellow,
            display: "grid", placeItems: "center", fontSize: 26, fontWeight: 900, flexShrink: 0,
          }}>{cta.name.slice(0, 1)}</div>
          <div>
            <div style={{fontSize: 26, fontWeight: 900, color: XL.ink, lineHeight: 1.15}}>{cta.name}</div>
            {cta.sub && <div style={{fontSize: 19, fontWeight: 700, color: XL.inkSoft, marginTop: 2}}>{cta.sub}</div>}
          </div>
        </div>

        <div style={{position: "relative", flexShrink: 0}}>
          {/* 点击后 6 方向欢快纸屑短线绽放 */}
          {burst > 0.01 && burst < 0.99 && [0, 60, 120, 180, 240, 300].map(deg => {
            const rad = deg * Math.PI / 180;
            const dist = 36 + burst * 34;
            return <div key={deg} style={{
              position: "absolute", left: "50%", top: "50%", width: 12, height: 4, borderRadius: 99,
              background: deg % 120 === 0 ? XL.red : XL.yellow, opacity: 1 - burst,
              transform: `translate(-50%,-50%) translate3d(${Math.cos(rad) * dist}px,${Math.sin(rad) * dist}px,0) rotate(${deg}deg)`,
            }}/>;
          })}
          <div style={{
            padding: "11px 28px", borderRadius: 999, fontSize: 24, fontWeight: 900, whiteSpace: "nowrap",
            background: clicked ? XL.teal : XL.red, color: "#FFFFFF",
            border: `2px solid ${XL.border}`,
            transform: `scale(${btnScale.toFixed(4)})`,
          }}>
            {clicked ? (cta.doneText || "✓ 已关注") : (cta.buttonText || "+ 关注")}
          </div>
          {approach > 0.01 && cursorOut > 0.01 && <svg width={44} height={44} viewBox="0 0 36 36" style={{
            position: "absolute", right: -10, bottom: -24, opacity: approach * cursorOut,
            transform: `translate3d(${mix(44, 0, approach)}px,${mix(38, press * 6, approach)}px,0) scale(${1 - press * 0.14})`,
            filter: "drop-shadow(0 5px 8px rgba(0,0,0,0.35))",
          }}>
            <path d="M6 4 L28 16 L18 19 L14 29 Z" fill="#FFFFFF" stroke="#18181B" strokeWidth={2.5} strokeLinejoin="round"/>
          </svg>}
        </div>
      </div>
    </div>;
  };

  // =========================================================================
  // 3. 角落人物窗时的左上报刊标题块（严格对齐左 56px，与右上人物窗左右呼应）
  // =========================================================================
  const CornerStageHeader: React.FC<{scene: EditorialScene; t: number; start: number}> = ({scene, t, start}) => {
    const p = enter(t, start, 0.36, EASE.out);
    const kicker = scene.chapter || (scene.visual === "chart" ? "数据拆解" : scene.visual === "board" ? "深度对比" : "现场观察");
    const availW = scene.pip === "pill" ? 616 : scene.pip === "rect" ? 684 : 730;
    return <div style={{
      position: "absolute", left: 56, top: 188, width: availW, height: 220, zIndex: 20,
      display: "flex", flexDirection: "column", justifyContent: "center", gap: 12,
      opacity: p, transform: `translate3d(0,${(1 - p) * 18}px,0)`,
    }}>
      <div style={{display: "flex", alignItems: "center", gap: 10}}>
        <span style={{
          padding: "5px 16px", borderRadius: 8, background: XL.red, color: "#FFFFFF",
          fontSize: 21, fontWeight: 900, letterSpacing: 1.2,
        }}>{kicker}</span>
      </div>
      {scene.title && <div style={{
        fontSize: fitFont(scene.title, 58, availW, 38), fontWeight: 900, color: XL.ink, lineHeight: 1.12, letterSpacing: -0.5,
      }}>
        {scene.title}
      </div>}
      <div style={{width: `${Math.round(enter(t, start + 0.12, 0.45, EASE.out) * 58)}%`, height: 8, borderRadius: 4, background: XL.yellow}}/>
    </div>;
  };

  // 分屏模式下的紧凑单行标题头（位于下半舞台顶部，给图表/照片留足空间）
  const SplitStageHeader: React.FC<{scene: EditorialScene; t: number; start: number}> = ({scene, t, start}) => {
    const p = enter(t, start, 0.34, EASE.out);
    const kicker = scene.chapter || (scene.visual === "chart" ? "逻辑拆解" : scene.visual === "footage" ? "实景观察" : "要点拆解");
    return <div style={{
      display: "flex", alignItems: "center", justifyContent: "space-between",
      paddingBottom: 14, marginBottom: 18, borderBottom: `3px solid ${XL.border}`,
      opacity: p, transform: `translate3d(0,${(1 - p) * 14}px,0)`,
    }}>
      <div style={{display: "flex", alignItems: "center", gap: 14, minWidth: 0}}>
        <span style={{
          padding: "6px 16px", borderRadius: 8, background: XL.red, color: "#FFFFFF",
          fontSize: 22, fontWeight: 900, flexShrink: 0,
        }}>{kicker}</span>
        {scene.title && <span style={{
          fontSize: fitFont(scene.title, 44, 640, 30), fontWeight: 900, color: XL.ink, whiteSpace: "nowrap",
        }}>{scene.title}</span>}
      </div>
      <div style={{display: "flex", gap: 6, flexShrink: 0}}>
        <span style={{width: 10, height: 10, borderRadius: "50%", background: XL.red}}/>
        <span style={{width: 10, height: 10, borderRadius: "50%", background: XL.yellow, border: `1.5px solid ${XL.ink}`}}/>
        <span style={{width: 10, height: 10, borderRadius: "50%", background: XL.navy}}/>
      </div>
    </div>;
  };

  // =========================================================================
  // 4. B-ROLL A：PolaroidStage（拍立得杂志照片流 / 曾经vs如今对比拼贴）
  // =========================================================================
  const PolaroidStage: React.FC<{scene: EditorialScene; t: number}> = ({scene, t}) => {
    const s = st(scene);
    const inP = SMOOTH((t - scene.from + 0.14) / 0.32);
    const outP = 1 - SMOOTH((t - scene.to + 0.05) / 0.36);
    const vis = inP * outP;
    if (vis <= 0.001) return null;

    const [bx, by, bw, bh] = guidedBoxes(G, scene, plan.meta.faceBox as [number, number, number, number] | undefined)[0];
    const isSplit = scene.pip === "split";
    const slides = (s.slides.length ? s.slides : scene.items.map((it, i) => ({...it, at: s.items[i]})));
    let activeIdx = 0;
    slides.forEach((sl, i) => { if (t >= sl.at - 0.12) activeIdx = i; });
    const isBeforeAfter = slides.length === 2;

    return <div style={{position: "absolute", left: 0, top: 0, width: W, height: H, opacity: vis, zIndex: 15}}>
      {!isSplit && <CornerStageHeader scene={scene} t={t} start={s.start}/>}
      <div style={{position: "absolute", left: bx, top: by, width: bw, height: bh, display: "flex", flexDirection: "column"}}>
        {isSplit && <SplitStageHeader scene={scene} t={t} start={s.start}/>}

        {/* 双图对比模式（例如：曾经的高端大堂 vs 如今的杂物楼道） */}
        {isBeforeAfter ? (() => {
          const cardW = Math.floor((bw - 28) / 2);
          const stageH = bh - (isSplit ? 88 : 16);
          const vsP = enter(t, slides[1].at, 0.36, EASE.back);
          return <div style={{position: "relative", flex: 1, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 28}}>
            {slides.map((sl, i) => {
              const p = enter(t, sl.at, 0.42, EASE.back);
              const isBad = i === 1;
              const tilt = i === 0 ? -1.4 : 1.4;
              const zoom = mix(1.02, 1.09, SMOOTH((t - sl.at) / Math.max(1.5, scene.to - sl.at)));
              return <div key={i} style={{
                width: cardW, height: Math.min(stageH - 20, 620),
                background: XL.card, borderRadius: 20, padding: "14px 14px 20px", boxSizing: "border-box",
                border: `2.5px solid ${isBad ? XL.red : XL.border}`,
                boxShadow: isBad ? `8px 8px 0 ${XL.red}, 0 18px 36px rgba(0,0,0,0.12)` : `8px 8px 0 #DDD6C8, 0 16px 32px rgba(0,0,0,0.08)`,
                display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 14,
                opacity: enter(t, sl.at, 0.25),
                transform: `translate3d(0,${(1 - p) * 34}px,0) rotate(${tilt}deg) scale(${mix(0.92, 1, p)})`,
              }}>
                <div style={{position: "relative", flex: 1, borderRadius: 12, overflow: "hidden", background: "#E5DFD3"}}>
                  <div style={{width: "100%", height: "100%", transform: `scale(${zoom.toFixed(4)})`}}>
                    <Media image={sl.image} video={sl.video} videoStart={sl.videoStart} from={sl.at} t={t} crop={sl.crop}/>
                  </div>
                  <div style={{
                    position: "absolute", left: 12, top: 12, padding: "5px 14px", borderRadius: 8,
                    background: isBad ? XL.red : XL.navyDeep, color: "#FFFFFF", fontSize: 20, fontWeight: 900,
                  }}>{sl.label || (isBad ? "如今" : "曾经")}</div>
                </div>
                <div style={{padding: "2px 6px", display: "flex", alignItems: "center", justifyContent: "space-between"}}>
                  <HighlighterText text={sl.text || ""} t={t} at={sl.at + 0.12} fontSize={fitFont(sl.text || "", 34, cardW - 52, 24)} color={isBad ? XL.redSoft : XL.yellow} textColor={isBad ? XL.red : XL.ink}/>
                  <span style={{fontSize: 28, fontWeight: 900, color: isBad ? XL.red : XL.teal}}>{isBad ? "✕" : "✓"}</span>
                </div>
              </div>;
            })}
            {/* 中央对比演进箭头 */}
            {vsP > 0.01 && <div style={{
              position: "absolute", left: "50%", top: "46%", width: 64, height: 64, borderRadius: "50%",
              background: XL.red, color: "#FFFFFF", border: `3px solid ${XL.card}`,
              display: "grid", placeItems: "center", fontSize: 30, fontWeight: 900, zIndex: 10,
              boxShadow: "0 10px 24px rgba(220,38,38,0.42)",
              opacity: vsP, transform: `translate(-50%,-50%) scale(${mix(0.4, 1, vsP)})`,
            }}>→</div>}
          </div>;
        })() : (() => {
          // 多图拍立得画册流（例如 01 电梯 -> 02 楼道 -> 03 物业）：居中大图主拍立得 + 底部索引胶囊
          const sl = slides[activeIdx];
          const p = enter(t, sl.at, 0.38, EASE.back);
          const zoom = mix(1.02, 1.1, SMOOTH((t - sl.at) / Math.max(1.2, (slides[activeIdx + 1]?.at ?? scene.to) - sl.at)));
          const tilt = activeIdx % 2 === 0 ? -0.9 : 0.9;
          return <div style={{flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 18}}>
            {/* 顶部进度标签条（清晰展示 01 / 02 / 03 讲到哪一步） */}
            <div style={{display: "flex", gap: 12}}>
              {slides.map((item, i) => {
                const reached = i <= activeIdx, cur = i === activeIdx;
                return <div key={i} style={{
                  flex: 1, padding: "10px 14px", borderRadius: 12,
                  background: cur ? XL.ink : reached ? XL.card : XL.cardMuted,
                  border: `2px solid ${cur ? XL.ink : XL.borderSoft}`,
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                  color: cur ? XL.yellow : reached ? XL.ink : XL.inkMuted,
                  fontSize: 22, fontWeight: 900,
                }}>
                  <span style={{color: cur ? "#FFFFFF" : XL.red}}>0{i + 1}</span>
                  <span>{item.label || item.text}</span>
                </div>;
              })}
            </div>

            {/* 居中拍立得大图 */}
            <div style={{
              flex: 1, minHeight: 0, background: XL.card, borderRadius: 22, padding: "16px 16px 22px", boxSizing: "border-box",
              border: `2.5px solid ${XL.border}`,
              boxShadow: `10px 10px 0 ${XL.yellow}, 0 22px 44px rgba(0,0,0,0.12)`,
              display: "flex", flexDirection: "column", gap: 16,
              transform: `translate3d(0,${(1 - p) * 26}px,0) rotate(${tilt}deg) scale(${mix(0.95, 1, p)})`,
            }}>
              <div style={{position: "relative", flex: 1, minHeight: 0, borderRadius: 14, overflow: "hidden", background: "#E5DFD3"}}>
                <div style={{width: "100%", height: "100%", transform: `scale(${zoom.toFixed(4)})`}}>
                  <Media image={sl.image} video={sl.video} videoStart={sl.videoStart} from={sl.at} t={t} crop={sl.crop}/>
                </div>
                <div style={{
                  position: "absolute", left: 16, top: 16, padding: "6px 18px", borderRadius: 8,
                  background: XL.red, color: "#FFFFFF", fontSize: 22, fontWeight: 900,
                  border: `2px solid ${XL.card}`,
                }}>0{activeIdx + 1} · {sl.label || "现场细节"}</div>
              </div>
              <div style={{display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 8px"}}>
                <HighlighterText text={sl.text || ""} t={t} at={sl.at + 0.08} fontSize={40} color={XL.yellow}/>
                <span style={{fontSize: 22, fontWeight: 800, color: XL.inkMuted}}>{activeIdx + 1} / {slides.length}</span>
              </div>
            </div>
          </div>;
        })()}
      </div>
    </div>;
  };

  // =========================================================================
  // 5. B-ROLL B：EditorialVideoStage（干净画框实景视频 + 下方报刊观察条，绝不拿黑盒挡视频）
  // =========================================================================
  const EditorialVideoStage: React.FC<{scene: EditorialScene; t: number}> = ({scene, t}) => {
    const s = st(scene);
    const inP = SMOOTH((t - scene.from + 0.14) / 0.32);
    const outP = 1 - SMOOTH((t - scene.to + 0.05) / 0.36);
    const vis = inP * outP;
    if (vis <= 0.001) return null;

    const [bx, by, bw, bh] = guidedBoxes(G, scene, plan.meta.faceBox as [number, number, number, number] | undefined)[0];
    const isSplit = scene.pip === "split";
    const dur = Math.max(0.1, scene.to - scene.from);
    const reframed = Math.min(Math.max(t, scene.from), scene.to - 0.06);
    const camTf = footageTransform(scene.camera, (reframed - scene.from) / dur);
    const cues = scene.items.map((item, i) => ({...item, at: s.items[i]}));
    let activeIdx = 0;
    cues.forEach((c, i) => { if (t >= c.at - 0.08) activeIdx = i; });
    const curCue = cues[activeIdx] || cues[0];

    return <div style={{position: "absolute", left: 0, top: 0, width: W, height: H, opacity: vis, zIndex: 15}}>
      {!isSplit && <CornerStageHeader scene={scene} t={t} start={s.start}/>}
      <div style={{position: "absolute", left: bx, top: by, width: bw, height: bh, display: "flex", flexDirection: "column", gap: 16}}>
        {isSplit && <SplitStageHeader scene={scene} t={t} start={s.start}/>}

        {/* 干净白色相纸框住实景视频，绝无黑盒子盖在画面上 */}
        <div style={{
          flex: 1, minHeight: 0, background: XL.card, borderRadius: 22, padding: 12, boxSizing: "border-box",
          border: `2.5px solid ${XL.border}`,
          boxShadow: "0 20px 44px -12px rgba(24,24,27,0.18)",
          display: "flex", flexDirection: "column",
        }}>
          <div style={{position: "relative", flex: 1, minHeight: 0, borderRadius: 14, overflow: "hidden", background: "#18181B"}}>
            <div style={{width: "100%", height: "100%", transform: camTf, transformOrigin: "50% 50%"}}>
              <Media image={scene.image} video={scene.video} videoStart={scene.videoStart} from={scene.from} t={reframed} crop={scene.crop}/>
            </div>
            <div style={{
              position: "absolute", left: 16, top: 16, display: "inline-flex", alignItems: "center", gap: 8,
              padding: "6px 16px", borderRadius: 99, background: "rgba(255,255,255,0.94)",
              border: `2px solid ${XL.border}`, color: XL.ink, fontSize: 20, fontWeight: 900,
            }}>
              <span style={{width: 10, height: 10, borderRadius: "50%", background: XL.red}}/>
              实景画面
            </div>
          </div>
        </div>

        {/* 视频下方独立干净报刊结论条 */}
        {curCue && <div style={{
          background: XL.card, borderRadius: 18, padding: "18px 26px",
          border: `2.5px solid ${XL.border}`, borderLeft: `10px solid ${XL.red}`,
          boxShadow: "0 12px 26px rgba(24,24,27,0.1)",
          display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16,
        }}>
          <div style={{display: "flex", alignItems: "center", gap: 14}}>
            <span style={{
              padding: "4px 12px", borderRadius: 8, background: XL.redSoft, color: XL.red,
              fontSize: 20, fontWeight: 900,
            }}>要点 0{activeIdx + 1}</span>
            <HighlighterText text={curCue.text} t={t} at={curCue.at} fontSize={fitFont(curCue.text, 40, bw - 260, 28)} color={XL.yellow}/>
          </div>
          {cues.length > 1 && <div style={{display: "flex", gap: 8}}>
            {cues.map((_, i) => <span key={i} style={{
              width: i === activeIdx ? 28 : 10, height: 10, borderRadius: 99,
              background: i === activeIdx ? XL.red : "#D6CFC3",
            }}/>)}
          </div>}
        </div>}
      </div>
    </div>;
  };

  // =========================================================================
  // 6. B-ROLL C：WhiteboardChartStage（小Lin说招牌白板财经图表：剪刀差/柱状图/恶性循环）
  // =========================================================================
  const WhiteboardChartStage: React.FC<{scene: EditorialScene; t: number}> = ({scene, t}) => {
    const s = st(scene);
    const inP = SMOOTH((t - scene.from + 0.14) / 0.32);
    const outP = 1 - SMOOTH((t - scene.to + 0.05) / 0.36);
    const vis = inP * outP;
    if (vis <= 0.001) return null;

    const [bx, by, bw, bh] = guidedBoxes(G, scene, plan.meta.faceBox as [number, number, number, number] | undefined)[0];
    const isSplit = scene.pip === "split";
    const cues = scene.items.map((item, i) => ({...item, at: s.items[i]}));
    const kind = scene.chartKind || "trend";
    let activeIdx = 0;
    cues.forEach((c, i) => { if (t >= c.at - 0.05) activeIdx = i; });

    return <div style={{position: "absolute", left: 0, top: 0, width: W, height: H, opacity: vis, zIndex: 15}}>
      {!isSplit && <CornerStageHeader scene={scene} t={t} start={s.start}/>}
      <div style={{position: "absolute", left: bx, top: by, width: bw, height: bh, display: "flex", flexDirection: "column"}}>
        {isSplit && <SplitStageHeader scene={scene} t={t} start={s.start}/>}

        <div style={{
          flex: 1, background: XL.card, borderRadius: 24, padding: "28px 32px", boxSizing: "border-box",
          border: `2.5px solid ${XL.border}`,
          boxShadow: `10px 10px 0 #E5DFD3, 0 20px 44px rgba(24,24,27,0.1)`,
          display: "flex", flexDirection: "column", justifyContent: "space-between", position: "relative", overflow: "hidden",
        }}>
          {/* 模式 A：双曲线剪刀差趋势图（朱红上行 vs 深蓝下行 + 红色手绘交叉警示圈） */}
          {kind === "trend" && (() => {
            const iw = bw - 68, chartH = Math.round((bh - (isSplit ? 140 : 60)) * 0.68);
            const x0 = 54, x1 = iw - 28, yTop = 36, yBot = chartH - 36;
            const d1 = enter(t, (cues[0]?.at ?? s.start) + 0.05, 0.85, EASE.out);
            const d2 = enter(t, (cues[1]?.at ?? s.start + 1.4) + 0.05, 0.85, EASE.out);
            const crossP = enter(t, (cues[1]?.at ?? s.start + 1.4) + 0.55, 0.42, EASE.back);
            const upPath = `M ${x0} ${yBot - 24} C ${mix(x0, x1, 0.35)} ${yBot - 36} ${mix(x0, x1, 0.6)} ${mix(yBot, yTop, 0.55)} ${x1} ${yTop + 16}`;
            const dnPath = `M ${x0} ${yTop + 26} C ${mix(x0, x1, 0.35)} ${yTop + 34} ${mix(x0, x1, 0.62)} ${mix(yTop, yBot, 0.65)} ${x1} ${yBot - 18}`;
            const crossX = mix(x0, x1, 0.555), crossY = mix(yTop, yBot, 0.505);
            const lbl0 = cues[0]?.label || cues[0]?.text || "上行";
            const lbl1 = cues[1]?.label || cues[1]?.text || "下行";
            const shownCues = cues.slice(0, 3).filter(c => t >= c.at - 0.08);
            return <>
              <div style={{position: "relative", width: iw, height: chartH}}>
                <svg width={iw} height={chartH} style={{overflow: "visible"}}>
                  {/* 坐标网格与纵轴文字 */}
                  {[[0, "高"], [0.5, "中"], [1, "低"]].map(([r, lab], idx) => {
                    const yy = mix(yTop, yBot, r as number);
                    return <g key={idx}>
                      <line x1={x0} y1={yy} x2={x1} y2={yy} stroke={idx === 2 ? XL.border : "#E5DFD3"} strokeWidth={idx === 2 ? 2.5 : 1.5} strokeDasharray={idx === 2 ? undefined : "7 7"}/>
                      <text x={x0 - 16} y={yy + 7} textAnchor="end" fill={XL.inkMuted} fontSize={20} fontWeight={800}>{lab}</text>
                    </g>;
                  })}
                  <line x1={x0} y1={yTop - 10} x2={x0} y2={yBot} stroke={XL.border} strokeWidth={2.5}/>
                  {/* 区域轻色填充 */}
                  <path d={`${upPath} L ${x1} ${yBot} L ${x0} ${yBot} Z`} fill="rgba(220,38,38,0.09)" opacity={d1}/>
                  <path d={`${dnPath} L ${x1} ${yBot} L ${x0} ${yBot} Z`} fill="rgba(29,78,216,0.08)" opacity={d2}/>
                  {/* 两条干净实线 */}
                  <path d={upPath} fill="none" stroke={XL.red} strokeWidth={7} strokeLinecap="round" pathLength={1} strokeDasharray={`${d1} 1`}/>
                  <path d={dnPath} fill="none" stroke={XL.navy} strokeWidth={7} strokeLinecap="round" pathLength={1} strokeDasharray={`${d2} 1`}/>
                  {d1 > 0.9 && <circle cx={x1} cy={yTop + 16} r={9} fill={XL.red} stroke="#FFFFFF" strokeWidth={3}/>}
                  {d2 > 0.9 && <circle cx={x1} cy={yBot - 18} r={9} fill={XL.navy} stroke="#FFFFFF" strokeWidth={3}/>}
                  {/* 手绘感红色拐点虚线圈（精准套在双线交叉点上） */}
                  {crossP > 0.01 && <g opacity={crossP}>
                    <circle cx={crossX} cy={crossY} r={34 * crossP} fill="rgba(253,224,71,0.34)" stroke={XL.red} strokeWidth={3.5} strokeDasharray="10 6"/>
                    <rect x={crossX - 58} y={crossY - 78} width={116} height={34} rx={8} fill={XL.red}/>
                    <text x={crossX} y={crossY - 54} textAnchor="middle" fill="#FFFFFF" fontSize={20} fontWeight={900}>风险拐点</text>
                  </g>}
                </svg>
                {/* 端点清晰数据胶囊 */}
                <div style={{position: "absolute", right: 24, top: 8, padding: "6px 16px", borderRadius: 10, background: XL.redSoft, border: `2px solid ${XL.red}`, color: XL.red, fontSize: 22, fontWeight: 900, opacity: d1}}>
                  {lbl0}
                </div>
                <div style={{position: "absolute", right: 24, bottom: 44, padding: "6px 16px", borderRadius: 10, background: XL.navySoft, border: `2px solid ${XL.navy}`, color: XL.navyDeep, fontSize: 22, fontWeight: 900, opacity: d2}}>
                  {lbl1}
                </div>
              </div>

              {/* 底部结构化结论卡片（已出场项自动撑满宽度，绝不留空洞） */}
              <div style={{display: "flex", gap: 18}}>
                {shownCues.map((cue, i) => {
                  const p = enter(t, cue.at, 0.36, EASE.back);
                  const cur = i === activeIdx;
                  const accent = i === 0 ? XL.red : i === 1 ? XL.navy : XL.ink;
                  return <div key={i} style={{
                    flex: 1, padding: "20px 22px", borderRadius: 16,
                    background: cur ? XL.yellowSoft : XL.cardMuted,
                    border: `2.5px solid ${cur ? XL.border : XL.borderSoft}`,
                    opacity: enter(t, cue.at, 0.25), transform: `translate3d(0,${(1 - p) * 18}px,0)`,
                  }}>
                    <div style={{fontSize: 18, fontWeight: 900, color: accent, marginBottom: 6}}>0{i + 1} · {cue.label || "信号"}</div>
                    <div style={{fontSize: fitFont(cue.text, 36, Math.floor(iw / Math.max(1, shownCues.length)) - 44, 24), fontWeight: 900, color: XL.ink}}>{cue.text}</div>
                  </div>;
                })}
              </div>
            </>;
          })()}

          {/* 模式 B：阶梯下降财经柱状图（翡绿 -> 琥珀 -> 朱红 + 顶部红色趋势下坠箭头） */}
          {kind === "bars" && (() => {
            const count = Math.max(2, cues.length);
            const heights = count === 4 ? [0.88, 0.65, 0.42, 0.24] : count === 3 ? [0.86, 0.54, 0.24] : [0.85, 0.32];
            const palette = [XL.teal, XL.amber, XL.red, XL.ink];
            const arrowP = enter(t, (cues[count - 1]?.at ?? s.start + 1.8), 0.55, EASE.out);
            return <div style={{flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", position: "relative"}}>
              {/* 顶部红色趋势下滑弧线箭头 */}
              {arrowP > 0.01 && <svg width="100%" height={120} viewBox="0 0 860 120" style={{position: "absolute", left: 0, top: 20, pointerEvents: "none", overflow: "visible"}}>
                <defs>
                  <marker id="xlRedArrow" markerWidth="10" markerHeight="10" refX="7" refY="5" orient="auto">
                    <path d="M0,1 L9,5 L0,9 Z" fill={XL.red}/>
                  </marker>
                </defs>
                <path d="M 150 26 Q 440 16 720 116" fill="none" stroke={XL.red} strokeWidth={5.5} strokeDasharray="12 8" strokeLinecap="round" markerEnd="url(#xlRedArrow)" opacity={arrowP}/>
              </svg>}

              <div style={{flex: 1, display: "flex", alignItems: "flex-end", justifyContent: "space-around", gap: 28, padding: "54px 16px 0", borderBottom: `3px solid ${XL.border}`}}>
                {cues.map((cue, i) => {
                  const barP = enter(t, cue.at + 0.05, 0.62, EASE.out);
                  const pop = enter(t, cue.at, 0.36, EASE.back);
                  const col = palette[i] || XL.red;
                  const cur = i === activeIdx;
                  const hPct = Math.round((heights[i] ?? 0.4) * barP * 100);
                  return <div key={i} style={{flex: 1, height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", gap: 14}}>
                    <div style={{
                      padding: "6px 16px", borderRadius: 99, background: cur ? XL.ink : XL.cardMuted,
                      color: cur ? XL.yellow : col, border: `2px solid ${cur ? XL.ink : col}`,
                      fontSize: 22, fontWeight: 900, opacity: pop, transform: `translate3d(0,${(1 - pop) * 16}px,0)`,
                    }}>{cue.label || `阶段 0${i + 1}`}</div>
                    <div style={{
                      width: "70%", maxWidth: 168, height: `${Math.max(10, hPct)}%`,
                      borderRadius: "16px 16px 0 0", background: col,
                      border: `2.5px solid ${XL.border}`, borderBottom: "none",
                      boxShadow: cur ? `8px 0 0 ${XL.yellow}` : undefined,
                    }}/>
                  </div>;
                })}
              </div>

              <div style={{display: "flex", justifyContent: "space-around", gap: 16, paddingTop: 22}}>
                {cues.map((cue, i) => {
                  const cur = i === activeIdx;
                  return <div key={i} style={{flex: 1, textAlign: "center", opacity: enter(t, cue.at, 0.25)}}>
                    {cur ? <HighlighterText text={cue.text} t={t} at={cue.at} fontSize={34} color={XL.yellow}/> :
                      <div style={{fontSize: 32, fontWeight: 900, color: XL.inkSoft}}>{cue.text}</div>}
                  </div>;
                })}
              </div>
            </div>;
          })()}

          {/* 模式 C：白板恶性循环因果闭环图（3大白卡节点 + 顺时针红色粗弧箭头 + 中央警示章） */}
          {kind === "cycle" && (() => {
            const iw = bw - 64, ih = bh - (isSplit ? 148 : 64);
            const ringCues = cues.slice(0, 3);
            const cx = iw / 2, cy = ih * 0.5;
            const rx = Math.min(iw * 0.33, 280), ry = Math.min(ih * 0.31, 175);
            const angles = [-Math.PI / 2, Math.PI / 6, Math.PI * 5 / 6];
            const rotPhase = (t - scene.from) * 0.6;
            const centerPop = enter(t, (cues[2]?.at ?? s.start + 1.5), 0.42, EASE.back);
            return <div style={{position: "relative", width: "100%", height: "100%"}}>
              <svg width={iw} height={ih} style={{position: "absolute", inset: 0, overflow: "visible", pointerEvents: "none"}}>
                <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke={XL.redSoft} strokeWidth={18}/>
                <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke={XL.red} strokeWidth={5} strokeDasharray="22 14" strokeDashoffset={-rotPhase * 76}/>
                {[0, 1, 2].map(k => {
                  const ang = rotPhase * 1.4 + k * (Math.PI * 2 / 3);
                  return <circle key={k} cx={cx + Math.cos(ang) * rx} cy={cy + Math.sin(ang) * ry} r={8} fill={XL.red} stroke="#FFFFFF" strokeWidth={3}/>;
                })}
              </svg>

              {/* 中央朱红警示核心 */}
              <div style={{
                position: "absolute", left: cx - 96, top: cy - 42, width: 192, height: 84, borderRadius: 16,
                background: XL.red, color: "#FFFFFF", border: `3px solid ${XL.border}`,
                boxShadow: `6px 6px 0 ${XL.yellow}`,
                display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                opacity: centerPop, transform: `scale(${mix(0.6, 1 + Math.sin(t * 4) * 0.03, centerPop)})`,
              }}>
                <div style={{fontSize: 30, fontWeight: 900, letterSpacing: 2}}>恶性循环</div>
              </div>

              {ringCues.map((cue, i) => {
                const ang = angles[i];
                const nx = cx + Math.cos(ang) * rx;
                const ny = cy + Math.sin(ang) * ry;
                const nodeW = 290, nodeH = 92;
                const p = enter(t, cue.at, 0.38, EASE.back);
                const cur = i === activeIdx;
                return <div key={i} style={{
                  position: "absolute", left: nx - nodeW / 2, top: ny - nodeH / 2, width: nodeW, height: nodeH,
                  borderRadius: 18, padding: "12px 20px", boxSizing: "border-box",
                  background: cur ? XL.yellowSoft : XL.card,
                  border: `2.5px solid ${cur ? XL.red : XL.border}`,
                  boxShadow: cur ? `6px 6px 0 ${XL.red}` : "0 10px 24px rgba(24,24,27,0.1)",
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 12,
                  opacity: enter(t, cue.at, 0.25), transform: `scale(${mix(0.84, cur ? 1.05 : 1, p)})`,
                }}>
                  <span style={{
                    width: 34, height: 34, borderRadius: 10, background: cur ? XL.red : XL.ink, color: "#FFFFFF",
                    display: "grid", placeItems: "center", fontSize: 18, fontWeight: 900, flexShrink: 0,
                  }}>0{i + 1}</span>
                  <span style={{fontSize: fitFont(cue.text, 34, nodeW - 86, 24), fontWeight: 900, color: XL.ink}}>{cue.text}</span>
                </div>;
              })}
            </div>;
          })()}
        </div>
      </div>
    </div>;
  };

  // =========================================================================
  // 7. B-ROLL D：WhiteboardCompareStage（小Lin说「表层误区 ✕ → 穿透本质 → 底层真相 ✓」白板）
  // =========================================================================
  const WhiteboardCompareStage: React.FC<{scene: EditorialScene; t: number}> = ({scene, t}) => {
    const s = st(scene);
    const inP = SMOOTH((t - scene.from + 0.14) / 0.32);
    const outP = 1 - SMOOTH((t - scene.to + 0.05) / 0.36);
    const vis = inP * outP;
    if (vis <= 0.001) return null;

    const [bx, by, bw, bh] = guidedBoxes(G, scene, plan.meta.faceBox as [number, number, number, number] | undefined)[0];
    const isSplit = scene.pip === "split";
    const cues = scene.items.map((item, i) => ({...item, at: s.items[i]}));

    return <div style={{position: "absolute", left: 0, top: 0, width: W, height: H, opacity: vis, zIndex: 15}}>
      {!isSplit && <CornerStageHeader scene={scene} t={t} start={s.start}/>}
      <div style={{position: "absolute", left: bx, top: by, width: bw, height: bh, display: "flex", flexDirection: "column", justifyContent: "center", gap: 22}}>
        {isSplit && <SplitStageHeader scene={scene} t={t} start={s.start}/>}

        {cues.slice(0, 2).map((cue, i) => {
          const isTruth = i === 1;
          const p = enter(t, cue.at, 0.4, EASE.back);
          const arrowP = i === 0 && cues[1] ? enter(t, cues[1].at - 0.1, 0.36, EASE.back) : 0;
          return <React.Fragment key={i}>
            <div style={{
              background: isTruth ? XL.card : XL.cardMuted, borderRadius: 24, padding: "36px 38px",
              border: `3px solid ${isTruth ? XL.border : XL.borderSoft}`,
              boxShadow: isTruth ? `10px 10px 0 ${XL.yellow}, 0 18px 36px rgba(24,24,27,0.12)` : "0 10px 24px rgba(24,24,27,0.06)",
              display: "flex", flexDirection: "column", gap: 18,
              opacity: enter(t, cue.at, 0.25), transform: `translate3d(0,${(1 - p) * 24}px,0) scale(${mix(0.95, 1, p)})`,
            }}>
              <div style={{display: "flex", alignItems: "center", justifyContent: "space-between"}}>
                <span style={{
                  padding: "6px 18px", borderRadius: 8, fontSize: 22, fontWeight: 900,
                  background: isTruth ? XL.ink : "#E5DFD3", color: isTruth ? XL.yellow : XL.inkSoft,
                }}>{cue.label || (isTruth ? "底层真相" : "表层痛点")}</span>
                <span style={{
                  width: 48, height: 48, borderRadius: "50%", display: "grid", placeItems: "center",
                  background: isTruth ? XL.teal : XL.red, color: "#FFFFFF", fontSize: 28, fontWeight: 900,
                }}>{isTruth ? "✓" : "✕"}</span>
              </div>
              <div>
                {isTruth
                  ? <HighlighterText text={cue.text} t={t} at={cue.at + 0.14} fontSize={fitFont(cue.text, 56, bw - 100, 34)} color={XL.yellow}/>
                  : <StrikeText text={cue.text} t={t} at={cues[1]?.at ?? cue.at + 1.2} fontSize={fitFont(cue.text, 52, bw - 100, 32)} color={XL.inkSoft}/>}
              </div>
            </div>
            {i === 0 && cues[1] && <div style={{
              display: "flex", justifyContent: "center", opacity: arrowP, transform: `scale(${mix(0.5, 1, arrowP)})`,
            }}>
              <div style={{
                padding: "8px 28px", borderRadius: 99, background: XL.red, color: "#FFFFFF",
                fontSize: 24, fontWeight: 900, border: `2.5px solid ${XL.border}`,
                boxShadow: "0 8px 20px rgba(220,38,38,0.3)",
              }}>穿透表象看本质 ↓</div>
            </div>}
          </React.Fragment>;
        })}

        {cues[2] && (() => {
          const c = cues[2], p = enter(t, c.at, 0.4, EASE.back);
          return <div style={{
            background: XL.ink, color: XL.yellow, borderRadius: 20, padding: "22px 32px",
            display: "flex", alignItems: "center", justifyContent: "center", gap: 14,
            opacity: enter(t, c.at, 0.25), transform: `translate3d(0,${(1 - p) * 20}px,0)`,
            boxShadow: `8px 8px 0 ${XL.red}`,
          }}>
            <span style={{fontSize: 26}}>★</span>
            <span style={{fontSize: fitFont(c.text, 40, bw - 120, 28), fontWeight: 900}}>{c.text}</span>
          </div>;
        })()}
      </div>
    </div>;
  };

  // =========================================================================
  // 8. 真人全屏叠加 MG（干净纸片剪贴 / 荧光笔引语 / 红色盖章 / 整齐清单，零杂乱散图标）
  // =========================================================================
  const LiveEditorialOverlay: React.FC<{scene: EditorialScene; t: number}> = ({scene, t}) => {
    const s = st(scene);
    const inP = enter(t, s.start, 0.34, EASE.back);
    const outP = 1 - interpolate(t, [s.end - 0.28, s.end], [0, 1], {...CLAMP, easing: EASE.exit});
    const vis = inP * outP;
    if (vis <= 0.001) return null;

    const cues = scene.items.map((item, i) => ({...item, at: s.items[i]}));
    const anchor = guidedAnchor(scene);
    const boxes = guidedBoxes(G, scene, plan.meta.faceBox as [number, number, number, number] | undefined);
    const [bx, by, bw, bh] = boxes[0];
    let activeIdx = 0;
    cues.forEach((c, i) => { if (t >= c.at - 0.05) activeIdx = i; });

    // A. 顶部短横幅（ticker + anchor:top）或左右划线对照贴纸
    if (scene.visual === "ticker") {
      if (anchor === "top" || cues.length === 1) {
        const c = cues[activeIdx] || cues[0];
        return <div style={{
          position: "absolute", left: bx, top: by, width: bw, height: bh, zIndex: 32, pointerEvents: "none",
          display: "flex", alignItems: "center", justifyContent: "center",
          opacity: vis, transform: `translate3d(0,${(1 - inP) * -20}px,0)`,
        }}>
          <div style={{
            background: XL.card, borderRadius: 16, padding: "14px 32px",
            border: `2.5px solid ${XL.border}`, borderLeft: `10px solid ${XL.red}`,
            boxShadow: `6px 6px 0 ${XL.yellow}, 0 14px 28px rgba(0,0,0,0.22)`,
            display: "flex", alignItems: "center", gap: 14,
          }}>
            {scene.chapter && <span style={{padding: "4px 12px", borderRadius: 6, background: XL.red, color: "#FFFFFF", fontSize: 20, fontWeight: 900}}>{scene.chapter}</span>}
            <span style={{fontSize: 40, fontWeight: 900, color: XL.ink}}>{c?.text}</span>
          </div>
        </div>;
      }
      // 2句快速对比贴纸（左红叉划掉 vs 右荧光笔高亮）
      return <div style={{
        position: "absolute", left: bx, top: by, width: bw, height: bh, zIndex: 32, pointerEvents: "none",
        display: "flex", alignItems: "center", justifyContent: "center", gap: 20, opacity: vis,
      }}>
        {cues.slice(0, 2).map((cue, i) => {
          const p = enter(t, cue.at, 0.34, EASE.back);
          const isNeg = i === 0;
          return <div key={i} style={{
            background: XL.card, borderRadius: 18, padding: "18px 28px",
            border: `2.5px solid ${isNeg ? XL.borderSoft : XL.border}`,
            boxShadow: isNeg ? "0 12px 24px rgba(0,0,0,0.2)" : `7px 7px 0 ${XL.yellow}, 0 16px 32px rgba(0,0,0,0.26)`,
            opacity: enter(t, cue.at, 0.2), transform: `translate3d(0,${(1 - p) * 20}px,0) scale(${mix(0.88, 1, p)})`,
            display: "flex", alignItems: "center", gap: 12,
          }}>
            <span style={{fontSize: 26, fontWeight: 900, color: isNeg ? XL.red : XL.teal}}>{isNeg ? "✕" : "✓"}</span>
            {isNeg ? <StrikeText text={cue.text} t={t} at={cue.at} fontSize={36}/> : <HighlighterText text={cue.text} t={t} at={cue.at} fontSize={40}/>}
          </div>;
        })}
      </div>;
    }

    // B. 左右双白卡 VS 对比（parallel）
    if (scene.visual === "parallel") {
      const cardW = 446;
      return <div style={{
        position: "absolute", left: 56, top: by, width: 968, height: bh, zIndex: 32, pointerEvents: "none",
        display: "flex", alignItems: "center", justifyContent: "center", gap: 28, opacity: vis,
      }}>
        {cues.slice(0, 2).map((cue, i) => {
          const p = enter(t, cue.at, 0.36, EASE.back);
          const isRight = i === 1;
          return <div key={i} style={{
            width: cardW, background: XL.card, borderRadius: 20, padding: "20px 26px", boxSizing: "border-box",
            border: `2.5px solid ${isRight ? XL.border : XL.borderSoft}`,
            boxShadow: isRight ? `8px 8px 0 ${XL.yellow}, 0 18px 34px rgba(0,0,0,0.28)` : "0 12px 24px rgba(0,0,0,0.22)",
            opacity: enter(t, cue.at, 0.22), transform: `translate3d(${(1 - p) * (isRight ? 28 : -28)}px,0,0)`,
            display: "flex", flexDirection: "column", gap: 10,
          }}>
            <div style={{display: "flex", alignItems: "center", justifyContent: "space-between"}}>
              <span style={{fontSize: 19, fontWeight: 900, color: isRight ? XL.red : XL.inkMuted}}>{cue.label || (isRight ? "买家真正在看" : "以为很重要")}</span>
              <span style={{fontSize: 24, fontWeight: 900, color: isRight ? XL.teal : XL.red}}>{isRight ? "✓" : "✕"}</span>
            </div>
            <div style={{alignSelf: "flex-start"}}>
              {isRight ? <HighlighterText text={cue.text} t={t} at={cue.at} fontSize={fitFont(cue.text, 40, cardW - 64, 28)}/> :
                <StrikeText text={cue.text} t={t} at={cues[1]?.at ?? cue.at + 0.8} fontSize={fitFont(cue.text, 36, cardW - 64, 26)}/>}
            </div>
          </div>;
        })}
      </div>;
    }

    // C. 红色报刊橡皮印章（stamp）
    if (scene.visual === "stamp") {
      const c = cues[0];
      const at = c?.at ?? s.start;
      const slam = interpolate(t, [at, at + 0.16, at + 0.28], [1.68, 0.94, 1], {...CLAMP, easing: EASE.out});
      const op = enter(t, at, 0.12, EASE.out) * outP;
      const isNeg = negative(c?.text || c?.sourceText || scene.title);
      const col = isNeg ? XL.red : XL.red;
      return <div style={{
        position: "absolute", left: bx, top: by, width: bw, height: bh, zIndex: 32, pointerEvents: "none",
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, opacity: op,
      }}>
        <div style={{
          background: "rgba(255,253,248,0.96)", borderRadius: 18, padding: "14px 36px",
          border: `4px solid ${col}`, outline: `2px solid ${col}`, outlineOffset: -9,
          boxShadow: "0 18px 40px rgba(0,0,0,0.34)",
          transform: `scale(${slam}) rotate(-3.5deg)`,
          display: "flex", alignItems: "center", gap: 14,
        }}>
          <span style={{fontSize: 36, fontWeight: 900, color: col}}>!</span>
          <span style={{fontSize: fitFont(c?.text || "", 52, bw - 140, 34), fontWeight: 900, color: col, letterSpacing: 2}}>{c?.text}</span>
        </div>
        {cues[1] && <div style={{
          background: XL.ink, color: XL.yellow, padding: "6px 22px", borderRadius: 99,
          fontSize: 26, fontWeight: 900, opacity: enter(t, cues[1].at, 0.24),
        }}>{cues[1].text}</div>}
      </div>;
    }

    // D. 快速预警贴纸清单（tags）—— 4项时采用 2×2 报刊方阵，≤3项单行居中，整齐不挤
    if (scene.visual === "tags") {
      const twoByTwo = cues.length === 4;
      return <div style={{
        position: "absolute", left: bx, top: by, width: bw, height: bh, zIndex: 32, pointerEvents: "none",
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, opacity: vis,
      }}>
        {scene.title && <div style={{
          padding: "5px 18px", borderRadius: 8, background: XL.red, color: "#FFFFFF",
          fontSize: 20, fontWeight: 900, letterSpacing: 1.5, border: `2px solid ${XL.border}`,
        }}>{scene.title}</div>}
        <div style={{
          display: twoByTwo ? "grid" : "flex",
          gridTemplateColumns: twoByTwo ? "repeat(2, minmax(0, 360px))" : undefined,
          justifyContent: "center", gap: 12, width: "100%",
        }}>
          {cues.map((cue, i) => {
            const p = enter(t, cue.at, 0.34, EASE.back);
            const cur = i === activeIdx;
            return <div key={i} style={{
              background: cur ? XL.yellow : XL.card, borderRadius: 16, padding: twoByTwo ? "11px 22px" : "14px 24px",
              border: `2.5px solid ${XL.border}`,
              boxShadow: cur ? `5px 5px 0 ${XL.red}` : "0 10px 22px rgba(0,0,0,0.22)",
              display: "inline-flex", alignItems: "center", justifyContent: twoByTwo ? "center" : "flex-start", gap: 10,
              opacity: enter(t, cue.at, 0.2), transform: `translate3d(0,${(1 - p) * 18}px,0) scale(${mix(0.88, cur ? 1.03 : 1, p)})`,
            }}>
              <span style={{
                width: 28, height: 28, borderRadius: 8, background: XL.red, color: "#FFFFFF",
                display: "grid", placeItems: "center", fontSize: 16, fontWeight: 900, flexShrink: 0,
              }}>0{i + 1}</span>
              <span style={{fontSize: twoByTwo ? 30 : 32, fontWeight: 900, color: XL.ink}}>{cue.text}</span>
            </div>;
          })}
        </div>
      </div>;
    }

    // E. 逻辑组合舞台（combo）—— 干净水平递进卡片流（表象 -> 箭号 -> 结论）
    if (scene.visual === "combo") {
      return <div style={{
        position: "absolute", left: bx, top: by, width: bw, height: bh, zIndex: 32, pointerEvents: "none",
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, opacity: vis,
      }}>
        {scene.title && <div style={{
          padding: "5px 18px", borderRadius: 8, background: XL.ink, color: XL.yellow,
          fontSize: 21, fontWeight: 900, letterSpacing: 1.5,
        }}>{scene.title}</div>}
        <div style={{display: "flex", alignItems: "center", justifyContent: "center", gap: 14, width: "100%"}}>
          {cues.map((cue, i) => {
            const p = enter(t, cue.at, 0.36, EASE.back);
            const isLast = i === cues.length - 1;
            const cur = i === activeIdx;
            return <React.Fragment key={i}>
              {i > 0 && <span style={{fontSize: 32, fontWeight: 900, color: XL.yellow, textShadow: "0 3px 10px rgba(0,0,0,0.7)", opacity: enter(t, cue.at, 0.2)}}>→</span>}
              <div style={{
                background: isLast ? XL.red : cur ? XL.yellow : XL.card,
                color: isLast ? "#FFFFFF" : XL.ink,
                borderRadius: 18, padding: "16px 24px", border: `2.5px solid ${XL.border}`,
                boxShadow: isLast ? `6px 6px 0 ${XL.yellow}, 0 16px 32px rgba(0,0,0,0.28)` : "0 12px 24px rgba(0,0,0,0.24)",
                opacity: enter(t, cue.at, 0.2), transform: `translate3d(0,${(1 - p) * 20}px,0) scale(${mix(0.88, cur ? 1.04 : 1, p)})`,
                fontSize: fitFont(cue.text, cues.length >= 3 ? 32 : 38, Math.floor(bw / cues.length) - 44, 24), fontWeight: 900, whiteSpace: "nowrap",
              }}>{cue.text}</div>
            </React.Fragment>;
          })}
        </div>
      </div>;
    }

    // F. 荧光笔金句主卡（kinetic） & 结尾互动卡（callout）
    const mainCue = cues[0];
    const subCue = cues[1];
    return <div style={{
      position: "absolute", left: bx, top: by, width: bw, height: bh, zIndex: 32, pointerEvents: "none",
      display: "flex", alignItems: "center", justifyContent: "center", opacity: vis,
    }}>
      <div style={{
        background: XL.card, borderRadius: 22, padding: "22px 38px", maxWidth: 900,
        border: `3px solid ${XL.border}`,
        boxShadow: `9px 9px 0 ${scene.visual === "callout" ? XL.teal : XL.yellow}, 0 18px 40px rgba(0,0,0,0.32)`,
        display: "flex", flexDirection: "column", alignItems: "center", gap: 10,
        transform: `translate3d(0,${(1 - inP) * 24}px,0) scale(${mix(0.92, 1, inP)})`,
      }}>
        {scene.title && <div style={{
          padding: "4px 16px", borderRadius: 99, background: scene.visual === "callout" ? XL.teal : XL.red,
          color: "#FFFFFF", fontSize: 20, fontWeight: 900, letterSpacing: 1.5,
        }}>{scene.title}</div>}
        {mainCue && <HighlighterText text={mainCue.text} t={t} at={mainCue.at} fontSize={fitFont(mainCue.text, 48, 820, 32)} color={XL.yellow}/>}
        {subCue && t >= subCue.at - 0.05 && <div style={{
          fontSize: fitFont(subCue.text, 30, 800, 22), fontWeight: 800, color: XL.inkSoft,
          opacity: enter(t, subCue.at, 0.25),
        }}>{subCue.text}</div>}
      </div>
    </div>;
  };

  // =========================================================================
  // 9. 智能自适应报刊字幕（亮纸面用深墨字+荧光黄高亮；全屏真人用纯白字+利落深墨底条）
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

  const XiaoLinSubtitle: React.FC<{t: number; onPaper: boolean}> = ({t, onPaper}) => {
    const cue = captions.find(c => t >= c.start && t < c.end);
    if (!cue) return null;
    const p = enter(t, cue.start, 0.14);
    const k = cue.key ? cue.text.indexOf(cue.key) : -1;
    const sub = plan.meta.subtitle || G.subtitle;

    return <div data-layout="subtitle" style={{
      position: "absolute", left: sub.x, top: sub.y, width: sub.width, zIndex: 40,
      display: "flex", justifyContent: "center", opacity: p, transform: `translateY(${(1 - p) * 8}px)`,
    }}>
      {onPaper ? (
        <div style={{
          fontSize: 50, lineHeight: 1.25, whiteSpace: "nowrap", fontWeight: 900,
          fontFamily: plan.meta.font ? '"Puhui",sans-serif' : UI_FONT,
          color: XL.ink, padding: "8px 22px", borderRadius: 14,
          background: "rgba(255,255,255,0.82)", border: `2px solid ${XL.borderSoft}`,
          boxShadow: "0 8px 20px rgba(24,24,27,0.08)",
        }}>
          {k < 0 ? cue.text : <>
            {cue.text.slice(0, k)}
            <span style={{background: XL.yellow, color: XL.ink, padding: "2px 8px", borderRadius: 8, margin: "0 2px"}}>{cue.key}</span>
            {cue.text.slice(k + cue.key!.length)}
          </>}
        </div>
      ) : (
        <div style={{
          fontSize: 48, lineHeight: 1.28, whiteSpace: "nowrap", fontWeight: 900,
          fontFamily: plan.meta.font ? '"Puhui",sans-serif' : UI_FONT,
          color: "#FFFFFF", padding: "10px 28px 12px", borderRadius: 16,
          background: "rgba(20,20,24,0.88)", border: "1.5px solid rgba(255,255,255,0.16)",
          boxShadow: "0 12px 28px rgba(0,0,0,0.42)",
        }}>
          {k < 0 ? cue.text : <>
            {cue.text.slice(0, k)}
            <span style={{color: XL.yellow}}>{cue.key}</span>
            {cue.text.slice(k + cue.key!.length)}
          </>}
        </div>
      )}
    </div>;
  };

  // =========================================================================
  // 10. 主合成时间轴
  // =========================================================================
  const Video: React.FC = () => {
    useLocalFont(mediaFile(plan.meta.font || "fonts/AlibabaPuHuiTi-Black.woff2"));
    const frame = useCurrentFrame(), {fps} = useVideoConfig(), t = frame / fps;
    const state = samplePresenter(presenterChanges, t, CANVAS);
    const areaRatio = (state.box[2] * state.box[3]) / (W * H);
    const paperOpacity = Math.max(interpolate(areaRatio, [0.42, 0.92], [1, 0], CLAMP), 1 - state.opacity);
    const progress = t / Math.max(1, plan.meta.duration);

    return <AbsoluteFill data-review-canvas style={{background: XL.paper, fontFamily: '"Puhui","PingFang SC",sans-serif', fontWeight: 900, color: XL.ink}}>
      {/* 1. 明亮暖白报刊点阵底板 */}
      <PaperCanvas opacity={paperOpacity} progress={progress} brandLabel={plan.meta.intro?.badge ? `${plan.meta.intro.badge} · ${plan.meta.title || ""}` : undefined}/>

      {/* 2. 白板 B-roll（拍立得照片流 / 实景视频 / 财经图表 / 深度对比板） */}
      {scenes.filter(sc => !sc.overlay && t >= sc.from - 0.18 && t < sc.to + 0.42).map(sc => {
        const s = st(sc);
        return <CountCtx.Provider key={`xl-b-${sc.from}`} value={s.countDeadline}>
          {sc.visual === "card-stream" && <PolaroidStage scene={sc} t={t}/>}
          {sc.visual === "footage" && <EditorialVideoStage scene={sc} t={t}/>}
          {sc.visual === "chart" && <WhiteboardChartStage scene={sc} t={t}/>}
          {(sc.visual === "board" || !["card-stream", "footage", "chart"].includes(sc.visual || "")) && <WhiteboardCompareStage scene={sc} t={t}/>}
        </CountCtx.Provider>;
      })}

      {/* 3. 主播人物层（全屏 <-> 顶部分屏 / 右上圆窗 / 右上矩窗 / 右上横窗 丝滑形变） */}
      <XiaoLinPresenter t={t}/>

      {/* 4. 全屏真人上的报刊剪贴与重点叠加 MG */}
      {scenes.filter(sc => sc.overlay && t >= sc.from - 0.1 && t < st(sc).end + 0.1).map(sc => {
        const s = st(sc);
        return <CountCtx.Provider key={`xl-o-${sc.from}`} value={s.countDeadline}>
          <LiveEditorialOverlay scene={sc} t={t}/>
        </CountCtx.Provider>;
      })}

      {/* 5. 片头报刊主封面 & 引导关注交互卡 */}
      <MagazineIntro t={t}/>
      <EditorialFollowCta t={t}/>

      {/* 6. 自适应报刊字幕 */}
      <XiaoLinSubtitle t={t} onPaper={paperOpacity > 0.5}/>
    </AbsoluteFill>;
  };

  const SafeVideo: React.FC = () => {
    const face = plan.meta.faceBox || G.faceBox;
    return <AbsoluteFill>
      <Video/>
      {G.platform.map(([x, y, w, h], i) => <div key={i} style={{position: "absolute", left: x, top: y, width: w, height: h, background: "rgba(220,38,38,0.22)"}}/>)}
      <div style={{position: "absolute", left: G.safe[0], top: G.safe[1], width: G.safe[2], height: G.safe[3], border: "2px dashed #0D9488"}}/>
      <div style={{position: "absolute", left: face[0], top: face[1], width: face[2], height: face[3], border: "2px dashed #D97706"}}/>
    </AbsoluteFill>;
  };

  return {Video, SafeVideo};
}
