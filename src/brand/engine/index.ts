// 标志引擎的类型化入口：同一组参数化 SVG 生成图标、字标（与变形，留给登录页与关于页）。
import { installBrand } from "./brand.js";
import { installPrism } from "./prism.js";
import glyphs from "./glyphs.json";

export type BrandTheme = "dark" | "light";

export interface IconOptions {
  uid: string;
  size: number;
  /** 0–1 的循环相位：面上的光流动、视差 */
  ph?: number;
  /** 沿光束移动的光点位置（0–1）；不给就没有光点 */
  pulse?: number;
  /** 16px 档：去掉棱线与光点 */
  small?: boolean;
  /** 32–64px 档：去掉大气层 */
  compact?: boolean;
}

export interface WordmarkOptions {
  uid: string;
  w: number;
  h: number;
  ph?: number;
  pulse?: number;
}

interface Engine {
  prismIcon(theme: BrandTheme, o: IconOptions): string;
  prismWordmark(theme: BrandTheme, o: WordmarkOptions): string;
}

const G: Record<string, unknown> = { GLYPHS_ALL: glyphs };
installBrand(G);
installPrism(G);
const engine = G as unknown as Engine;

export function renderIcon(theme: BrandTheme, o: IconOptions): string {
  return engine.prismIcon(theme, o);
}

export function renderWordmark(theme: BrandTheme, o: WordmarkOptions): string {
  return engine.prismWordmark(theme, o);
}
