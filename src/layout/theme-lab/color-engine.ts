import type { MaterialVarName, SurfaceRole } from "../../primitive/material";
import type { ColorScheme } from "../../theme/types";
import type { CssVarName, LocalizedText } from "./token-schema";

/**
 * 第 2 层：纯函数色彩与 WCAG 2.1 对比度引擎（零 React / 零 DOM 依赖）。
 * 支持 HEX / RGB(A) / HSL(A) / OKLCH 精准解析、往返转换、主色联动派生与透明合成后的真实对比度校验。
 */

export interface RgbaColor {
  /** 0..255 */
  readonly r: number;
  /** 0..255 */
  readonly g: number;
  /** 0..255 */
  readonly b: number;
  /** 0..1 */
  readonly a: number;
}

export interface HslaColor {
  /** 0..360 */
  readonly h: number;
  /** 0..100 */
  readonly s: number;
  /** 0..100 */
  readonly l: number;
  /** 0..1 */
  readonly a: number;
}

export interface OklchColor {
  /** 0..1 */
  readonly l: number;
  /** 0..0.4 */
  readonly c: number;
  /** 0..360 */
  readonly h: number;
  /** 0..1 */
  readonly a: number;
}

export type ColorFormat = "oklch" | "hex" | "rgb" | "hsl";
export type ContrastGrade = "AAA" | "AA" | "AA-large" | "fail";

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function round(v: number, digits = 3): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

function normalizeHue(h: number): number {
  const mod = h % 360;
  return mod < 0 ? mod + 360 : mod;
}

function parseAlpha(raw: string | undefined): number | null {
  if (raw === undefined || raw === "") return 1;
  const s = raw.trim();
  if (s.endsWith("%")) {
    const n = Number(s.slice(0, -1));
    return Number.isFinite(n) ? clamp(n / 100, 0, 1) : null;
  }
  const n = Number(s);
  return Number.isFinite(n) ? clamp(n, 0, 1) : null;
}

function parseAngle(raw: string): number | null {
  const s = raw.trim().toLowerCase();
  if (s === "none") return 0;
  if (s.endsWith("deg")) {
    const n = Number(s.slice(0, -3));
    return Number.isFinite(n) ? normalizeHue(n) : null;
  }
  if (s.endsWith("rad")) {
    const n = Number(s.slice(0, -3));
    return Number.isFinite(n) ? normalizeHue((n * 180) / Math.PI) : null;
  }
  if (s.endsWith("turn")) {
    const n = Number(s.slice(0, -4));
    return Number.isFinite(n) ? normalizeHue(n * 360) : null;
  }
  const n = Number(s);
  return Number.isFinite(n) ? normalizeHue(n) : null;
}

// ── sRGB ↔ Linear sRGB ↔ OKLab ↔ OKLCH (Björn Ottosson exact matrices) ──────

function srgbToLinear(c255: number): number {
  const c = clamp(c255 / 255, 0, 1);
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(lin: number): number {
  const c = clamp(lin, 0, 1);
  const s = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  return clamp(Math.round(s * 255), 0, 255);
}

export function rgbaToOklch(rgba: RgbaColor): OklchColor {
  const r = srgbToLinear(rgba.r);
  const g = srgbToLinear(rgba.g);
  const b = srgbToLinear(rgba.b);

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

  const C = Math.hypot(A, B);
  const H = C < 1e-6 ? 0 : normalizeHue((Math.atan2(B, A) * 180) / Math.PI);

  return {
    l: clamp(round(L, 4), 0, 1),
    c: clamp(round(C, 4), 0, 0.4),
    h: round(H, 2),
    a: clamp(round(rgba.a, 3), 0, 1),
  };
}

export function oklchToRgba(oklch: OklchColor): RgbaColor {
  const L = clamp(oklch.l, 0, 1);
  const C = Math.max(0, oklch.c);
  const hRad = (normalizeHue(oklch.h) * Math.PI) / 180;
  const A = C * Math.cos(hRad);
  const B = C * Math.sin(hRad);

  const l_ = L + 0.3963377774 * A + 0.2158037573 * B;
  const m_ = L - 0.1055613458 * A - 0.0638541728 * B;
  const s_ = L - 0.0894841775 * A - 1.291485548 * B;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const b = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

  return {
    r: linearToSrgb(r),
    g: linearToSrgb(g),
    b: linearToSrgb(b),
    a: clamp(round(oklch.a, 3), 0, 1),
  };
}

// ── sRGB ↔ HSL ───────────────────────────────────────────────────────────────

export function rgbaToHsla(rgba: RgbaColor): HslaColor {
  const r = clamp(rgba.r, 0, 255) / 255;
  const g = clamp(rgba.g, 0, 255) / 255;
  const b = clamp(rgba.b, 0, 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;
  if (d > 1e-6) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
        break;
      case g:
        h = ((b - r) / d + 2) * 60;
        break;
      default:
        h = ((r - g) / d + 4) * 60;
        break;
    }
  }
  return {
    h: round(normalizeHue(h), 1),
    s: round(s * 100, 1),
    l: round(l * 100, 1),
    a: clamp(round(rgba.a, 3), 0, 1),
  };
}

export function hslaToRgba(hsla: HslaColor): RgbaColor {
  const h = normalizeHue(hsla.h) / 360;
  const s = clamp(hsla.s, 0, 100) / 100;
  const l = clamp(hsla.l, 0, 100) / 100;
  if (s === 0) {
    const v = Math.round(l * 255);
    return { r: v, g: v, b: v, a: clamp(round(hsla.a, 3), 0, 1) };
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return {
    r: Math.round(hue2rgb(h + 1 / 3) * 255 + 1e-9),
    g: Math.round(hue2rgb(h) * 255 + 1e-9),
    b: Math.round(hue2rgb(h - 1 / 3) * 255 + 1e-9),
    a: clamp(round(hsla.a, 3), 0, 1),
  };
}

// ── Parser & Formatters ──────────────────────────────────────────────────────

function parseHex(s: string): RgbaColor | null {
  const hex = s.slice(1);
  if (!/^[0-9a-f]+$/i.test(hex)) return null;
  if (hex.length === 3 || hex.length === 4) {
    const c0 = hex.charAt(0);
    const c1 = hex.charAt(1);
    const c2 = hex.charAt(2);
    const c3 = hex.charAt(3);
    const r = Number.parseInt(c0 + c0, 16);
    const g = Number.parseInt(c1 + c1, 16);
    const b = Number.parseInt(c2 + c2, 16);
    const a = hex.length === 4 ? Number.parseInt(c3 + c3, 16) / 255 : 1;
    return { r, g, b, a: round(a, 3) };
  }
  if (hex.length === 6 || hex.length === 8) {
    const r = Number.parseInt(hex.slice(0, 2), 16);
    const g = Number.parseInt(hex.slice(2, 4), 16);
    const b = Number.parseInt(hex.slice(4, 6), 16);
    const a = hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1;
    return { r, g, b, a: round(a, 3) };
  }
  return null;
}

function parseRgbChannel(raw: string): number | null {
  const s = raw.trim();
  if (s.endsWith("%")) {
    const n = Number(s.slice(0, -1));
    return Number.isFinite(n) ? clamp(Math.round((n / 100) * 255), 0, 255) : null;
  }
  const n = Number(s);
  return Number.isFinite(n) ? clamp(Math.round(n), 0, 255) : null;
}

function parseRgb(inner: string): RgbaColor | null {
  const slashParts = inner.split("/");
  if (slashParts.length > 2) return null;
  const rgbPart = slashParts[0]?.trim() ?? "";
  const alphaFromSlash = slashParts[1]?.trim();

  const tokens = rgbPart.includes(",")
    ? rgbPart.split(",").map((p) => p.trim()).filter(Boolean)
    : rgbPart.split(/\s+/).filter(Boolean);

  if (alphaFromSlash !== undefined && tokens.length !== 3) return null;
  if (alphaFromSlash === undefined && tokens.length !== 3 && tokens.length !== 4) return null;

  const r = parseRgbChannel(tokens[0] ?? "");
  const g = parseRgbChannel(tokens[1] ?? "");
  const b = parseRgbChannel(tokens[2] ?? "");
  const a = parseAlpha(alphaFromSlash ?? tokens[3]);
  if (r === null || g === null || b === null || a === null) return null;
  return { r, g, b, a: round(a, 3) };
}

function parsePercentNumber(raw: string): number | null {
  const s = raw.trim();
  if (!s.endsWith("%")) return null;
  const n = Number(s.slice(0, -1));
  return Number.isFinite(n) ? clamp(n, 0, 100) : null;
}

function parseHsl(inner: string): RgbaColor | null {
  const slashParts = inner.split("/");
  if (slashParts.length > 2) return null;
  const main = slashParts[0]?.trim() ?? "";
  const alphaFromSlash = slashParts[1]?.trim();
  const tokens = main.includes(",")
    ? main.split(",").map((p) => p.trim()).filter(Boolean)
    : main.split(/\s+/).filter(Boolean);

  if (alphaFromSlash !== undefined && tokens.length !== 3) return null;
  if (alphaFromSlash === undefined && tokens.length !== 3 && tokens.length !== 4) return null;

  const h = parseAngle(tokens[0] ?? "");
  const s = parsePercentNumber(tokens[1] ?? "");
  const l = parsePercentNumber(tokens[2] ?? "");
  const a = parseAlpha(alphaFromSlash ?? tokens[3]);
  if (h === null || s === null || l === null || a === null) return null;
  return hslaToRgba({ h, s, l, a });
}

function parseOklch(inner: string): RgbaColor | null {
  const slashParts = inner.split("/");
  if (slashParts.length > 2) return null;
  const main = slashParts[0]?.trim() ?? "";
  const alphaFromSlash = slashParts[1]?.trim();
  const tokens = main.split(/\s+/).filter(Boolean);
  if (tokens.length !== 3) return null;

  const rawL = tokens[0] ?? "";
  const l = rawL.endsWith("%") ? Number(rawL.slice(0, -1)) / 100 : Number(rawL);
  const rawC = tokens[1] ?? "";
  const c = rawC.endsWith("%") ? (Number(rawC.slice(0, -1)) / 100) * 0.4 : Number(rawC);
  const h = parseAngle(tokens[2] ?? "");
  const a = parseAlpha(alphaFromSlash);
  if (!Number.isFinite(l) || !Number.isFinite(c) || h === null || a === null) return null;
  if (l < 0 || l > 1 || c < 0) return null;
  return oklchToRgba({ l, c, h, a });
}

/** 解析 CSS 颜色字面量（hex / rgb / rgba / hsl / hsla / oklch / transparent）。 */
export function parseCssColor(input: string): RgbaColor | null {
  const s = input.trim();
  if (!s) return null;
  if (s.toLowerCase() === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  if (s.startsWith("#")) return parseHex(s);

  const fnMatch = s.match(/^([a-z]+)\(([^()]+)\)$/i);
  if (!fnMatch) return null;
  const fn = fnMatch[1]?.toLowerCase();
  const inner = fnMatch[2]?.trim() ?? "";
  switch (fn) {
    case "rgb":
    case "rgba":
      return parseRgb(inner);
    case "hsl":
    case "hsla":
      return parseHsl(inner);
    case "oklch":
      return parseOklch(inner);
    default:
      return null;
  }
}

function hex2(n: number): string {
  return clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0");
}

export function formatHex(rgba: RgbaColor, forceOpaque = false): string {
  const base = `#${hex2(rgba.r)}${hex2(rgba.g)}${hex2(rgba.b)}`;
  if (forceOpaque || rgba.a >= 0.999) return base;
  return `${base}${hex2(rgba.a * 255)}`;
}

export function formatRgb(rgba: RgbaColor): string {
  const r = clamp(Math.round(rgba.r), 0, 255);
  const g = clamp(Math.round(rgba.g), 0, 255);
  const b = clamp(Math.round(rgba.b), 0, 255);
  const a = clamp(round(rgba.a, 3), 0, 1);
  return a >= 0.999 ? `rgb(${r} ${g} ${b})` : `rgb(${r} ${g} ${b} / ${a})`;
}

export function formatHsl(rgba: RgbaColor): string {
  const { h, s, l, a } = rgbaToHsla(rgba);
  return a >= 0.999 ? `hsl(${h} ${s}% ${l}%)` : `hsl(${h} ${s}% ${l}% / ${a})`;
}

export function formatOklch(rgba: RgbaColor): string {
  const { l, c, h, a } = rgbaToOklch(rgba);
  const lStr = round(l, 3);
  const cStr = round(c, 3);
  const hStr = round(h, 1);
  return a >= 0.999 ? `oklch(${lStr} ${cStr} ${hStr})` : `oklch(${lStr} ${cStr} ${hStr} / ${a})`;
}

export function formatColor(rgba: RgbaColor, format: ColorFormat): string {
  switch (format) {
    case "hex":
      return formatHex(rgba);
    case "rgb":
      return formatRgb(rgba);
    case "hsl":
      return formatHsl(rgba);
    case "oklch":
      return formatOklch(rgba);
  }
}

export function detectColorFormat(raw: string): ColorFormat {
  const s = raw.trim().toLowerCase();
  if (s.startsWith("oklch(")) return "oklch";
  if (s.startsWith("hsl")) return "hsl";
  if (s.startsWith("rgb")) return "rgb";
  return "hex";
}

// ── WCAG 2.1 Contrast & Alpha Compositing ────────────────────────────────────

/** Porter-Duff source-over 合成：把半透明前景色合成到背景色上。 */
export function compositeOver(fg: RgbaColor, bg: RgbaColor): RgbaColor {
  const aF = clamp(fg.a, 0, 1);
  const aB = clamp(bg.a, 0, 1);
  const aOut = aF + aB * (1 - aF);
  if (aOut <= 1e-6) return { r: 0, g: 0, b: 0, a: 0 };
  return {
    r: Math.round((fg.r * aF + bg.r * aB * (1 - aF)) / aOut),
    g: Math.round((fg.g * aF + bg.g * aB * (1 - aF)) / aOut),
    b: Math.round((fg.b * aF + bg.b * aB * (1 - aF)) / aOut),
    a: round(aOut, 3),
  };
}

export function relativeLuminance(rgb: RgbaColor): number {
  const r = srgbToLinear(rgb.r);
  const g = srgbToLinear(rgb.g);
  const b = srgbToLinear(rgb.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(fg: RgbaColor, bg: RgbaColor, backdrop?: RgbaColor): number {
  const opaqueBg = bg.a < 0.999 && backdrop ? compositeOver(bg, backdrop) : bg;
  const effectiveFg = fg.a < 0.999 ? compositeOver(fg, opaqueBg) : fg;
  const l1 = relativeLuminance(effectiveFg);
  const l2 = relativeLuminance(opaqueBg);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return round((hi + 0.05) / (lo + 0.05), 2);
}

export function classifyContrast(ratio: number): ContrastGrade {
  if (ratio >= 7) return "AAA";
  if (ratio >= 4.5) return "AA";
  if (ratio >= 3) return "AA-large";
  return "fail";
}

export interface LightnessSuggestion {
  readonly direction: "lighten" | "darken";
  readonly suggested: RgbaColor;
  readonly achievedRatio: number;
}

/**
 * 在 OKLCH 空间沿明度轴二分搜索最小位移，寻找使前景色达到目标对比度（默认 AA 4.5:1）的温和建议。
 * 绝不强制锁死用户操作，仅作为可视化提示或一键微调辅助。
 */
export function suggestLightnessAdjustment(
  fg: RgbaColor,
  bg: RgbaColor,
  targetRatio = 4.5,
  backdrop?: RgbaColor,
): LightnessSuggestion | null {
  const opaqueBg = bg.a < 0.999 && backdrop ? compositeOver(bg, backdrop) : bg;
  if (contrastRatio(fg, opaqueBg) >= targetRatio) return null;

  const base = rgbaToOklch(fg);
  const tryDirection = (dir: "lighten" | "darken"): LightnessSuggestion | null => {
    let lo = dir === "lighten" ? base.l : 0;
    let hi = dir === "lighten" ? 1 : base.l;
    let best: RgbaColor | null = null;
    let bestRatio = 0;

    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      const cand = oklchToRgba({ ...base, l: mid });
      const r = contrastRatio(cand, opaqueBg);
      if (r >= targetRatio) {
        best = cand;
        bestRatio = r;
        if (dir === "lighten") hi = mid;
        else lo = mid;
      } else {
        if (dir === "lighten") lo = mid;
        else hi = mid;
      }
    }
    return best ? { direction: dir, suggested: best, achievedRatio: bestRatio } : null;
  };

  const lighter = tryDirection("lighten");
  const darker = tryDirection("darken");
  if (lighter && darker) {
    const dL = Math.abs(rgbaToOklch(lighter.suggested).l - base.l);
    const dD = Math.abs(rgbaToOklch(darker.suggested).l - base.l);
    return dL <= dD ? lighter : darker;
  }
  return lighter ?? darker;
}

export interface ContrastPairSpec {
  readonly id: string;
  readonly role?: SurfaceRole;
  readonly label: LocalizedText;
  readonly fgToken: CssVarName;
  readonly bgToken: CssVarName;
  readonly backdropToken?: CssVarName;
  readonly minRatio: number;
}

/** 按 SurfaceRole 编译期收窄背景变量的对比度规则：bgToken 严格限定为 MaterialVarName<R, "bg">。 */
export interface RoleContrastRule<R extends SurfaceRole = SurfaceRole> extends ContrastPairSpec {
  readonly role: R;
  readonly bgToken: MaterialVarName<R, "bg">;
}

export function defineRoleContrastRule<R extends SurfaceRole>(
  rule: RoleContrastRule<R>,
): RoleContrastRule<R> {
  return rule;
}

/** 由全站 SurfaceRole 自动推导的核心前背景对比度配对。 */
export const ROLE_CONTRAST_RULES: readonly RoleContrastRule[] = [
  defineRoleContrastRule<"canvas">({
    id: "role-canvas-primary",
    role: "canvas",
    label: { zh: "主正文 / 画布舞台 (canvas)", en: "Primary Text / Canvas" },
    fgToken: "--color-text-primary",
    bgToken: "--stage-bg",
    minRatio: 4.5,
  }),
  defineRoleContrastRule<"chrome">({
    id: "role-chrome-primary",
    role: "chrome",
    label: { zh: "主正文 / 外壳顶栏侧栏 (chrome)", en: "Primary Text / Chrome" },
    fgToken: "--color-text-primary",
    bgToken: "--chrome-bg",
    backdropToken: "--color-bg-page",
    minRatio: 4.5,
  }),
  defineRoleContrastRule<"panel">({
    id: "role-panel-primary",
    role: "panel",
    label: { zh: "主正文 / 常规面板 (panel)", en: "Primary Text / Panel" },
    fgToken: "--color-text-primary",
    bgToken: "--panel-bg",
    backdropToken: "--color-bg-page",
    minRatio: 4.5,
  }),
  defineRoleContrastRule<"elevated">({
    id: "role-elevated-primary",
    role: "elevated",
    label: { zh: "主正文 / 抬升表面 (elevated)", en: "Primary Text / Elevated" },
    fgToken: "--color-text-primary",
    bgToken: "--elevated-bg",
    backdropToken: "--color-bg-page",
    minRatio: 4.5,
  }),
  defineRoleContrastRule<"overlay">({
    id: "body-on-overlay",
    role: "overlay",
    label: { zh: "主正文 / 玻璃浮层 (overlay)", en: "Primary Text / Overlay" },
    fgToken: "--color-text-primary",
    bgToken: "--overlay-bg",
    backdropToken: "--color-bg-page",
    minRatio: 4.5,
  }),
];

export const CONTRAST_PAIRS: readonly ContrastPairSpec[] = [
  ...ROLE_CONTRAST_RULES,
  {
    id: "body-on-page",
    label: { zh: "主正文 / 页面底色", en: "Primary Text / Page" },
    fgToken: "--color-text-primary",
    bgToken: "--color-bg-page",
    minRatio: 4.5,
  },
  {
    id: "body-on-card",
    label: { zh: "主正文 / 卡片表面", en: "Primary Text / Card" },
    fgToken: "--color-text-primary",
    bgToken: "--card-bg",
    backdropToken: "--color-bg-page",
    minRatio: 4.5,
  },
  {
    id: "secondary-on-card",
    label: { zh: "次正文 / 卡片表面", en: "Secondary Text / Card" },
    fgToken: "--color-text-secondary",
    bgToken: "--card-bg",
    backdropToken: "--color-bg-page",
    minRatio: 4.5,
  },
  {
    id: "accent-text-on-page",
    label: { zh: "强调文字 / 页面底色", en: "Accent Text / Page" },
    fgToken: "--color-accent-text",
    bgToken: "--color-bg-page",
    minRatio: 4.5,
  },
  {
    id: "on-accent-btn",
    label: { zh: "按钮字 / 主强调按钮", en: "Text / Accent Button" },
    fgToken: "--color-text-on-accent",
    bgToken: "--color-accent-solid",
    minRatio: 4.5,
  },
  {
    id: "on-danger-btn",
    label: { zh: "按钮字 / 危险按钮", en: "Text / Danger Button" },
    fgToken: "--color-text-on-danger",
    bgToken: "--color-danger-solid",
    minRatio: 4.5,
  },
  {
    id: "success-on-card",
    label: { zh: "成功语义色 / 卡片", en: "Success / Card" },
    fgToken: "--color-success",
    bgToken: "--card-bg",
    backdropToken: "--color-bg-page",
    minRatio: 3,
  },
  {
    id: "warning-on-card",
    label: { zh: "警告语义色 / 卡片", en: "Warning / Card" },
    fgToken: "--color-warning",
    bgToken: "--card-bg",
    backdropToken: "--color-bg-page",
    minRatio: 3,
  },
  {
    id: "danger-on-card",
    label: { zh: "危险语义色 / 卡片", en: "Danger / Card" },
    fgToken: "--color-danger",
    bgToken: "--card-bg",
    backdropToken: "--color-bg-page",
    minRatio: 3,
  },
];

export interface ContrastEvaluation {
  readonly spec: ContrastPairSpec;
  readonly fg: RgbaColor;
  readonly bg: RgbaColor;
  readonly effectiveBg: RgbaColor;
  readonly ratio: number;
  readonly grade: ContrastGrade;
  readonly passes: boolean;
  readonly suggestion: LightnessSuggestion | null;
}

export function evaluateContrastPairs(
  resolvedValues: Readonly<Record<string, string>>,
): readonly ContrastEvaluation[] {
  const out: ContrastEvaluation[] = [];
  for (const spec of CONTRAST_PAIRS) {
    const fgRaw = resolvedValues[spec.fgToken];
    const bgRaw = resolvedValues[spec.bgToken];
    if (!fgRaw || !bgRaw) continue;
    const fg = parseCssColor(fgRaw);
    const bg = parseCssColor(bgRaw);
    if (!fg || !bg) continue;
    const backdrop = spec.backdropToken ? parseCssColor(resolvedValues[spec.backdropToken] ?? "") ?? undefined : undefined;
    const effectiveBg = bg.a < 0.999 && backdrop ? compositeOver(bg, backdrop) : bg;
    const ratio = contrastRatio(fg, bg, backdrop);
    const grade = classifyContrast(ratio);
    const passes = ratio >= spec.minRatio;
    const suggestion = passes ? null : suggestLightnessAdjustment(fg, effectiveBg, spec.minRatio);
    out.push({ spec, fg, bg, effectiveBg, ratio, grade, passes, suggestion });
  }
  return out;
}

// ── Accent Harmony Derivation ────────────────────────────────────────────────

export interface DeriveAccentOptions {
  /** 仅填充用户尚未手动覆盖的派生令牌（默认 true，不强行覆盖手调项） */
  readonly preserveManual?: Readonly<Record<string, string>>;
}

/**
 * 基于 OKLCH 从主强调色按当前主题明暗极性派生一整套协调的强调、悬停、柔和底、光晕、描边与按钮反差字色。
 */
export function deriveAccentHarmony(
  baseAccent: RgbaColor,
  colorScheme: ColorScheme,
  options?: DeriveAccentOptions,
): Record<string, string> {
  const isDark = colorScheme === "dark";
  const base = rgbaToOklch({ ...baseAccent, a: 1 });

  const solid = oklchToRgba(base);
  const solidHover = oklchToRgba({
    ...base,
    l: isDark ? clamp(base.l + 0.07, 0.15, 0.96) : clamp(base.l - 0.07, 0.18, 0.85),
    c: clamp(base.c * 1.06, 0, 0.34),
  });
  const accentText = oklchToRgba({
    ...base,
    l: isDark ? clamp(Math.max(base.l, 0.78), 0.78, 0.94) : clamp(Math.min(base.l, 0.48), 0.28, 0.48),
    c: clamp(base.c, 0.04, 0.28),
  });
  const accentTextHover = oklchToRgba({
    ...rgbaToOklch(accentText),
    l: isDark ? clamp(rgbaToOklch(accentText).l + 0.08, 0.84, 0.98) : clamp(rgbaToOklch(accentText).l - 0.08, 0.2, 0.42),
  });

  const darkInk: RgbaColor = { r: 9, g: 10, b: 16, a: 1 };
  const lightInk: RgbaColor = { r: 255, g: 255, b: 255, a: 1 };
  const onAccent = contrastRatio(darkInk, solid) >= contrastRatio(lightInk, solid) ? darkInk : lightInk;

  const derived: Record<string, string> = {
    "--color-accent-solid": formatHex(solid, true),
    "--color-accent-solid-hover": formatHex(solidHover, true),
    "--color-accent-text": formatHex(accentText, true),
    "--color-accent-text-hover": formatHex(accentTextHover, true),
    "--color-accent-tint": formatRgb({ ...solid, a: isDark ? 0.13 : 0.1 }),
    "--color-accent-glow": formatRgb({ ...solid, a: isDark ? 0.3 : 0.22 }),
    "--color-border-strong": formatRgb({ ...solid, a: isDark ? 0.28 : 0.3 }),
    "--card-border-hover": formatRgb({ ...solid, a: isDark ? 0.34 : 0.36 }),
    "--color-focus": formatHex(solid, true),
    "--color-text-on-accent": formatHex(onAccent, true),
  };

  const manual = options?.preserveManual;
  if (!manual) return derived;

  const filtered: Record<string, string> = {};
  for (const [k, v] of Object.entries(derived)) {
    if (k === "--color-accent-solid" || !(k in manual)) {
      filtered[k] = v;
    }
  }
  return filtered;
}
