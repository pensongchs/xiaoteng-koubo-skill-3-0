// 画幅排版：竖屏 9:16（1080×1920）与横屏 16:9（1920×1080）各自独立排版，不拉伸。
// 坐标唯一来源是 rules.mjs 的 GEOM；渲染器和分镜检查共用。
import {GEOM,geomFor,headingBox,sceneEnvelope} from "./rules.mjs";
import type {Box,Geom} from "./rules.mjs";
export type {Box};
export type Aspect="9:16"|"16:9";
export type Kind="type"|"cards"|"sticker"|"band"|"compare"|"focus";
export type Layout=Geom;
export const layoutFor=(aspect?:string):Layout=>geomFor(aspect);
export {GEOM,headingBox};
// 当前镜头图文的动画包络（含入场、接力推移、纵深缩放与图文位置调整）。
export function sceneBoxes(L:Layout,scene:{kind:Kind;overlay?:boolean;title?:string;accent?:string;placement?:{x:number;y:number;scale:number}}):Box[]{
  return sceneEnvelope(L,scene).map(e=>e.box);
}
