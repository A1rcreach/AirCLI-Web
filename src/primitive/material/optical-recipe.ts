import type { SurfaceMode, ThemeName } from "../theme/names";
import {
  OPTICAL_CHANNELS,
  OPTICAL_CHANNEL_OWNERSHIP,
  RETIRED_OPTICAL_PATCH_TOKENS,
  type OpticalChannelId,
} from "./optical-pipeline";

/**
 * 单一真相源光学配方体系（TS OpticalRecipe + 非阻塞光学诊断）：
 * - 为全部内置主题声明 5 通道光学配方元数据与 3D/Canvas 光学调色板，彻底消灭组件内 switch(theme)；
 * - 结构校验仅锁定通道完整性、令牌命名契约与单通道所有权，绝不对发光强度、描边亮度或对比度做编译期硬拦截；
 * - 对比度估算、外发光与描边可读性全部作为非阻塞诊断提示（severity: "info" | "hint"）供 ThemeLab 实时参考。
 */

export type RgbTriplet = readonly [number, number, number];

export interface GlobeOpticalPalette {
  readonly dark: number;
  readonly diffuse: number;
  readonly mapBrightness: number;
  readonly mapBaseBrightness: number;
  readonly baseColor: RgbTriplet;
  readonly markerColor: RgbTriplet;
  readonly glowColor: RgbTriplet;
  readonly arcColor: RgbTriplet;
  readonly onlineMarker: RgbTriplet;
  readonly warningMarker: RgbTriplet;
  readonly offlineMarker: RgbTriplet;
}

export interface OpticalChannelProfile {
  /** 该通道在当前主题下的参考令牌集合（必须为合法 --* 自定义属性名）。 */
  readonly tokens: readonly `--${string}`[];
  /** 归一化光学能量参考值（0..1，仅用于非阻塞诊断与可视化参考）。 */
  readonly intensity: number;
  /** 可选通道说明，用于 ThemeLab 提示与文档对齐。 */
  readonly note: string;
}

export interface OpticalReferenceSample {
  /** 画布底色参考（HEX / RGB / OKLCH）。 */
  readonly canvas: string;
  /** 主墨色参考。 */
  readonly ink: string;
  /** 静态高光描边参考（可含透明度）。 */
  readonly rim: string;
  /** 外发光/光晕参考（"none" 或色值）。 */
  readonly glow: string;
}

export interface OpticalRecipe {
  readonly id: ThemeName;
  readonly colorScheme: "light" | "dark";
  readonly surfaceMode: SurfaceMode;
  readonly channels: Readonly<Record<OpticalChannelId, OpticalChannelProfile>>;
  readonly reference: OpticalReferenceSample;
  readonly globe: GlobeOpticalPalette;
}

/** 高阶类型安全配方构造器：在编译期保留字面量精度并校验 5 通道结构完整性。 */
export function defineOpticalRecipe<const T extends OpticalRecipe>(recipe: T): T {
  return recipe;
}

const STANDARD_CHANNEL_TOKENS: Readonly<Record<OpticalChannelId, readonly `--${string}`[]>> = {
  "substrate-refraction": ["--card-bg", "--surface-blur", "--panel-backdrop-saturate", "--overlay-bg", "--overlay-blur"],
  "darkened-contact": ["--panel-contact-shadow", "--elevated-contact-shadow", "--overlay-shadow"],
  "specular-catchlight": ["--border-gradient-card-stop-1", "--border-gradient-elevated", "--overlay-rim"],
  "inner-thickness": ["--card-sheen", "--panel-thickness-shadow", "--elevated-thickness-shadow", "--overlay-sheen"],
  "surface-tiering": ["--surface-hero-bg", "--elevated-backdrop-blur", "--overlay-saturate"],
};

function buildChannels(
  intensities: Readonly<Record<OpticalChannelId, number>>,
  notes: Readonly<Record<OpticalChannelId, string>>,
): Readonly<Record<OpticalChannelId, OpticalChannelProfile>> {
  return {
    "substrate-refraction": {
      tokens: STANDARD_CHANNEL_TOKENS["substrate-refraction"],
      intensity: intensities["substrate-refraction"],
      note: notes["substrate-refraction"],
    },
    "darkened-contact": {
      tokens: STANDARD_CHANNEL_TOKENS["darkened-contact"],
      intensity: intensities["darkened-contact"],
      note: notes["darkened-contact"],
    },
    "specular-catchlight": {
      tokens: STANDARD_CHANNEL_TOKENS["specular-catchlight"],
      intensity: intensities["specular-catchlight"],
      note: notes["specular-catchlight"],
    },
    "inner-thickness": {
      tokens: STANDARD_CHANNEL_TOKENS["inner-thickness"],
      intensity: intensities["inner-thickness"],
      note: notes["inner-thickness"],
    },
    "surface-tiering": {
      tokens: STANDARD_CHANNEL_TOKENS["surface-tiering"],
      intensity: intensities["surface-tiering"],
      note: notes["surface-tiering"],
    },
  };
}

export const OPTICAL_RECIPES: Readonly<Record<ThemeName, OpticalRecipe>> = {
  light: defineOpticalRecipe({
    id: "light",
    colorScheme: "light",
    surfaceMode: "solid",
    channels: buildChannels(
      {
        "substrate-refraction": 0.25,
        "darkened-contact": 0.35,
        "specular-catchlight": 0.3,
        "inner-thickness": 0.2,
        "surface-tiering": 0.55,
      },
      {
        "substrate-refraction": "洁净珍珠白高通透实色基底",
        "darkened-contact": "柔和环境接触影，保持浅色通透",
        "specular-catchlight": "细微顶边高光丝线",
        "inner-thickness": "克制内收口，无灰雾感",
        "surface-tiering": "清晰的前中后景层级反差",
      },
    ),
    reference: {
      canvas: "#f7f8fc",
      ink: "#151926",
      rim: "rgba(255, 255, 255, 0.72)",
      glow: "none",
    },
    globe: {
      dark: 0,
      diffuse: 1.35,
      mapBrightness: 5.4,
      mapBaseBrightness: 0.06,
      baseColor: [0.95, 0.96, 0.99],
      markerColor: [0.23, 0.16, 1.0],
      glowColor: [0.76, 0.92, 1.0],
      arcColor: [0.36, 0.30, 0.96],
      onlineMarker: [0.06, 0.62, 0.44],
      warningMarker: [0.85, 0.47, 0.04],
      offlineMarker: [0.45, 0.50, 0.60],
    },
  }),

  dark: defineOpticalRecipe({
    id: "dark",
    colorScheme: "dark",
    surfaceMode: "frosted",
    channels: buildChannels(
      {
        "substrate-refraction": 0.55,
        "darkened-contact": 0.75,
        "specular-catchlight": 0.48,
        "inner-thickness": 0.3,
        "surface-tiering": 0.7,
      },
      {
        "substrate-refraction": "极夜炭黑烟熏磨砂基底",
        "darkened-contact": "深邃物理衰减接触影",
        "specular-catchlight": "锐利冷白顶边折痕高光",
        "inner-thickness": "2mm 烟熏玻璃微弱顶内发丝",
        "surface-tiering": "panel < elevated < overlay 景深递进",
      },
    ),
    reference: {
      canvas: "#0e1118",
      ink: "#eef2f9",
      rim: "rgba(255, 255, 255, 0.14)",
      glow: "none",
    },
    globe: {
      dark: 1,
      diffuse: 1.85,
      mapBrightness: 7.2,
      mapBaseBrightness: 0.04,
      baseColor: [0.16, 0.17, 0.22],
      markerColor: [1.0, 0.82, 0.89],
      glowColor: [0.76, 0.91, 0.99],
      arcColor: [1.0, 0.84, 0.90],
      onlineMarker: [0.24, 0.86, 0.64],
      warningMarker: [0.98, 0.75, 0.16],
      offlineMarker: [0.56, 0.62, 0.70],
    },
  }),

  glass: defineOpticalRecipe({
    id: "glass",
    colorScheme: "light",
    surfaceMode: "refractive",
    channels: buildChannels(
      {
        "substrate-refraction": 0.85,
        "darkened-contact": 0.4,
        "specular-catchlight": 0.7,
        "inner-thickness": 0.45,
        "surface-tiering": 0.8,
      },
      {
        "substrate-refraction": "冰晶液态玻璃高饱和折射",
        "darkened-contact": "轻盈冰蓝环境接触影",
        "specular-catchlight": "高折射率水晶体高光棱边",
        "inner-thickness": "晶莹液态玻璃内折射层",
        "surface-tiering": "通透悬浮玻璃多级景深",
      },
    ),
    reference: {
      canvas: "#e4f2fb",
      ink: "#102133",
      rim: "rgba(255, 255, 255, 0.82)",
      glow: "rgba(125, 211, 252, 0.22)",
    },
    globe: {
      dark: 0,
      diffuse: 1.4,
      mapBrightness: 5.2,
      mapBaseBrightness: 0.08,
      baseColor: [0.88, 0.95, 0.99],
      markerColor: [0.05, 0.58, 0.88],
      glowColor: [0.68, 0.92, 1.0],
      arcColor: [0.08, 0.65, 0.92],
      onlineMarker: [0.06, 0.72, 0.50],
      warningMarker: [0.85, 0.47, 0.04],
      offlineMarker: [0.45, 0.52, 0.62],
    },
  }),

  violet: defineOpticalRecipe({
    id: "violet",
    colorScheme: "dark",
    surfaceMode: "frosted",
    channels: buildChannels(
      {
        "substrate-refraction": 0.62,
        "darkened-contact": 0.72,
        "specular-catchlight": 0.55,
        "inner-thickness": 0.34,
        "surface-tiering": 0.72,
      },
      {
        "substrate-refraction": "紫晶暗夜磨砂基底",
        "darkened-contact": "深紫沉降接触影",
        "specular-catchlight": "薰衣草冷光高光锋线",
        "inner-thickness": "轻盈紫晶内厚度发丝",
        "surface-tiering": "三层渐进紫夜景深",
      },
    ),
    reference: {
      canvas: "#141022",
      ink: "#f2eeff",
      rim: "rgba(216, 180, 254, 0.22)",
      glow: "rgba(168, 85, 247, 0.16)",
    },
    globe: {
      dark: 1,
      diffuse: 1.75,
      mapBrightness: 5.6,
      mapBaseBrightness: 0.05,
      baseColor: [0.16, 0.13, 0.24],
      markerColor: [0.84, 0.70, 0.99],
      glowColor: [0.66, 0.45, 0.96],
      arcColor: [0.80, 0.68, 0.99],
      onlineMarker: [0.20, 0.83, 0.60],
      warningMarker: [0.98, 0.75, 0.14],
      offlineMarker: [0.58, 0.64, 0.72],
    },
  }),

  slate: defineOpticalRecipe({
    id: "slate",
    colorScheme: "dark",
    surfaceMode: "frosted",
    channels: buildChannels(
      {
        "substrate-refraction": 0.52,
        "darkened-contact": 0.7,
        "specular-catchlight": 0.45,
        "inner-thickness": 0.28,
        "surface-tiering": 0.68,
      },
      {
        "substrate-refraction": "冰川岩灰冷静磨砂基底",
        "darkened-contact": "克制岩灰沉降接触影",
        "specular-catchlight": "冰蓝微锋高光丝边",
        "inner-thickness": "微弱冷调内厚度线",
        "surface-tiering": "精密工程三层景深",
      },
    ),
    reference: {
      canvas: "#0f1722",
      ink: "#e6f1fa",
      rim: "rgba(148, 210, 252, 0.18)",
      glow: "none",
    },
    globe: {
      dark: 1,
      diffuse: 1.75,
      mapBrightness: 5.6,
      mapBaseBrightness: 0.05,
      baseColor: [0.11, 0.16, 0.22],
      markerColor: [0.49, 0.83, 0.99],
      glowColor: [0.32, 0.74, 0.95],
      arcColor: [0.49, 0.83, 0.99],
      onlineMarker: [0.20, 0.83, 0.60],
      warningMarker: [0.98, 0.75, 0.14],
      offlineMarker: [0.58, 0.64, 0.72],
    },
  }),

  lumen: defineOpticalRecipe({
    id: "lumen",
    colorScheme: "dark",
    surfaceMode: "refractive",
    channels: buildChannels(
      {
        "substrate-refraction": 0.92,
        "darkened-contact": 0.82,
        "specular-catchlight": 0.68,
        "inner-thickness": 0.4,
        "surface-tiering": 0.88,
      },
      {
        "substrate-refraction": "Lumen 深空光学折射玻璃",
        "darkened-contact": "深邃暗缝与物理衰减影",
        "specular-catchlight": "双峰定向棱镜高光丝边",
        "inner-thickness": "2mm 烟熏棱镜玻璃厚度",
        "surface-tiering": "强烈空间透视景深分权",
      },
    ),
    reference: {
      canvas: "#0b0f1b",
      ink: "#edf5ff",
      rim: "rgba(186, 230, 253, 0.24)",
      glow: "rgba(147, 197, 253, 0.14)",
    },
    globe: {
      dark: 1,
      diffuse: 1.9,
      mapBrightness: 7.4,
      mapBaseBrightness: 0.04,
      baseColor: [0.10, 0.13, 0.21],
      markerColor: [0.64, 0.88, 1.0],
      glowColor: [0.58, 0.78, 1.0],
      arcColor: [0.76, 0.68, 1.0],
      onlineMarker: [0.26, 0.88, 0.68],
      warningMarker: [0.98, 0.76, 0.18],
      offlineMarker: [0.54, 0.60, 0.70],
    },
  }),
};

/** 按主题名获取光学配方单一真相源（未指定时回退 dark）。 */
export function getOpticalRecipe(theme: ThemeName | undefined): OpticalRecipe {
  return theme ? OPTICAL_RECIPES[theme] : OPTICAL_RECIPES.dark;
}

/**
 * 结构完整性与单通道所有权校验（仅检结构与契约，绝不限制发光/描边/对比度审美自由）：
 * 返回违规列表；空数组表示结构合法。
 */
export function validateOpticalRecipeStructure(recipe: OpticalRecipe): readonly string[] {
  const errors: string[] = [];
  const retired = new Set<string>(RETIRED_OPTICAL_PATCH_TOKENS);
  const seenTokens = new Map<string, OpticalChannelId>();

  for (const channelId of OPTICAL_CHANNELS) {
    const profile = recipe.channels[channelId];
    if (!profile) {
      errors.push(`[${recipe.id}] 缺少必需光学通道：${channelId}`);
      continue;
    }
    if (!Array.isArray(profile.tokens) || profile.tokens.length === 0) {
      errors.push(`[${recipe.id}] 通道 ${channelId} 必须至少声明一个 CSS 令牌`);
      continue;
    }
    for (const token of profile.tokens) {
      if (!token.startsWith("--")) {
        errors.push(`[${recipe.id}] 通道 ${channelId} 包含非法令牌名：${token}`);
      }
      if (retired.has(token)) {
        errors.push(`[${recipe.id}] 通道 ${channelId} 引用了已退场补丁令牌：${token}`);
      }
      const prevOwner = seenTokens.get(token);
      if (prevOwner && prevOwner !== channelId) {
        errors.push(`[${recipe.id}] 令牌 ${token} 同时声明在 ${prevOwner} 与 ${channelId}，违反单通道所有权`);
      } else {
        seenTokens.set(token, channelId);
      }
    }
    if (!Number.isFinite(profile.intensity) || profile.intensity < 0 || profile.intensity > 1) {
      errors.push(`[${recipe.id}] 通道 ${channelId} intensity 必须位于 [0, 1]`);
    }
  }

  // 校验 3D 球体调色板 RGB 分量合法性
  const triplets: readonly [string, RgbTriplet][] = [
    ["baseColor", recipe.globe.baseColor],
    ["markerColor", recipe.globe.markerColor],
    ["glowColor", recipe.globe.glowColor],
    ["arcColor", recipe.globe.arcColor],
    ["onlineMarker", recipe.globe.onlineMarker],
    ["warningMarker", recipe.globe.warningMarker],
    ["offlineMarker", recipe.globe.offlineMarker],
  ];
  for (const [name, rgb] of triplets) {
    if (rgb.length !== 3 || rgb.some((v) => !Number.isFinite(v) || v < 0 || v > 1)) {
      errors.push(`[${recipe.id}] globe.${name} 必须为 3 分量 [0, 1] 有限数值`);
    }
  }

  // 确保全局通道元数据完整对齐
  for (const channelId of OPTICAL_CHANNELS) {
    if (!OPTICAL_CHANNEL_OWNERSHIP[channelId]) {
      errors.push(`全局 OPTICAL_CHANNEL_OWNERSHIP 缺少通道：${channelId}`);
    }
  }

  return errors;
}

// ── 非阻塞光学诊断（仅提示参考，永不阻断用户保存或构建）──────────────────────────

export type OpticalDiagnosticSeverity = "info" | "hint";

export type OpticalDiagnosticCode =
  | "contrast-estimate"
  | "dark-glow-intensity"
  | "rim-visibility"
  | "backdrop-budget";

export interface OpticalDiagnostic {
  readonly code: OpticalDiagnosticCode;
  readonly severity: OpticalDiagnosticSeverity;
  readonly channel?: OpticalChannelId;
  readonly metric?: string;
  readonly message: {
    readonly zh: string;
    readonly en: string;
  };
}

export interface OpticalTokenSnapshot {
  readonly colorScheme: "light" | "dark";
  readonly canvas?: string;
  readonly ink?: string;
  readonly rim?: string;
  readonly glow?: string;
  readonly blurPx?: number;
}

interface ParsedRgba {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

function parseSimpleColor(raw: string | undefined): ParsedRgba | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  if (!s || s === "none" || s === "transparent") return { r: 0, g: 0, b: 0, a: 0 };

  if (s.startsWith("#")) {
    const hex = s.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const c0 = hex.charAt(0);
      const c1 = hex.charAt(1);
      const c2 = hex.charAt(2);
      const c3 = hex.charAt(3);
      const r = parseInt(c0 + c0, 16);
      const g = parseInt(c1 + c1, 16);
      const b = parseInt(c2 + c2, 16);
      const a = hex.length === 4 ? parseInt(c3 + c3, 16) / 255 : 1;
      return Number.isNaN(r + g + b + a) ? null : { r, g, b, a };
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      return Number.isNaN(r + g + b + a) ? null : { r, g, b, a };
    }
  }

  const rgbMatch = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(s);
  if (rgbMatch) {
    const r = Number(rgbMatch[1]);
    const g = Number(rgbMatch[2]);
    const b = Number(rgbMatch[3]);
    const rawA = rgbMatch[4];
    const a = rawA === undefined ? 1 : rawA.endsWith("%") ? Number(rawA.slice(0, -1)) / 100 : Number(rawA);
    if ([r, g, b, a].every(Number.isFinite)) return { r, g, b, a: clamp01(a) };
  }

  const oklchMatch = /^oklch\(\s*([\d.]+%?)[\s,]+([\d.]+)[\s,]+([\d.]+(?:deg)?)(?:\s*\/\s*([\d.]+%?))?\s*\)$/.exec(s);
  if (oklchMatch) {
    const rawL = oklchMatch[1] ?? "";
    const l = rawL.endsWith("%") ? Number(rawL.slice(0, -1)) / 100 : Number(rawL);
    const rawA = oklchMatch[4];
    const a = rawA === undefined ? 1 : rawA.endsWith("%") ? Number(rawA.slice(0, -1)) / 100 : Number(rawA);
    if (Number.isFinite(l) && Number.isFinite(a)) {
      const approx = Math.round(clamp01(l) * 255);
      return { r: approx, g: approx, b: approx, a: clamp01(a) };
    }
  }

  return null;
}

function relativeLuminance(c: ParsedRgba): number {
  const lin = (v255: number) => {
    const v = clamp01(v255 / 255);
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
}

function estimateContrast(fg: ParsedRgba, bg: ParsedRgba): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function isOpticalRecipe(input: OpticalRecipe | OpticalTokenSnapshot): input is OpticalRecipe {
  return "channels" in input && "globe" in input;
}

/**
 * 纯 TS 非阻塞光学诊断引擎：
 * 针对给定配方或实时令牌快照，输出对比度估算、暗色外发光强度提示、静态描边可见度与模糊预算参考。
 * 所有条目均为 "info" 或 "hint"，绝不阻断任何实验性/霓虹/高对比度主题的保存与构建。
 */
export function diagnoseOpticalRecipe(
  input: OpticalRecipe | OpticalTokenSnapshot,
): readonly OpticalDiagnostic[] {
  const snapshot: OpticalTokenSnapshot = isOpticalRecipe(input)
    ? {
        colorScheme: input.colorScheme,
        canvas: input.reference.canvas,
        ink: input.reference.ink,
        rim: input.reference.rim,
        glow: input.reference.glow,
      }
    : input;

  const diagnostics: OpticalDiagnostic[] = [];
  const canvasColor = parseSimpleColor(snapshot.canvas);
  const inkColor = parseSimpleColor(snapshot.ink);

  if (canvasColor && inkColor) {
    const ratio = estimateContrast(inkColor, canvasColor);
    const formatted = `${ratio.toFixed(1)}:1`;
    if (ratio < 4.5) {
      diagnostics.push({
        code: "contrast-estimate",
        severity: "hint",
        metric: formatted,
        message: {
          zh: `正文估算对比度为 ${formatted}（偏低，若追求长文阅读清晰度可适当拉开墨色与画布明度差）`,
          en: `Estimated ink/canvas contrast is ${formatted} (consider widening luminance separation for body text readability)`,
        },
      });
    } else {
      diagnostics.push({
        code: "contrast-estimate",
        severity: "info",
        metric: formatted,
        message: {
          zh: `正文估算对比度 ${formatted}，主墨色与画布层次清晰`,
          en: `Estimated ink/canvas contrast is ${formatted} with clear foreground legibility`,
        },
      });
    }
  }

  const glowColor = parseSimpleColor(snapshot.glow);
  if (snapshot.colorScheme === "dark" && glowColor && glowColor.a > 0.25) {
    const glowLum = relativeLuminance(glowColor);
    if (glowLum > 0.2) {
      diagnostics.push({
        code: "dark-glow-intensity",
        severity: "hint",
        channel: "darkened-contact",
        metric: `alpha ${Math.round(glowColor.a * 100)}%`,
        message: {
          zh: "暗色画布检测到较强亮色外发光（适合霓虹/实验风格；若追求冷静电影质感可减弱外发光强度）",
          en: "Strong bright outer glow on dark canvas (great for neon/experimental themes; soften if aiming for understated cinema depth)",
        },
      });
    }
  }

  const rimColor = parseSimpleColor(snapshot.rim);
  if (rimColor) {
    if (rimColor.a > 0.55 && snapshot.colorScheme === "dark") {
      diagnostics.push({
        code: "rim-visibility",
        severity: "hint",
        channel: "specular-catchlight",
        metric: `alpha ${Math.round(rimColor.a * 100)}%`,
        message: {
          zh: "暗色静态描边不透明度偏高（呈现硬朗轮廓感；如需柔和玻璃丝边可适度降低透明度）",
          en: "High static rim opacity on dark surface (creates crisp graphic outlines; lower alpha for subtler glass catchlights)",
        },
      });
    } else if (rimColor.a > 0 && rimColor.a < 0.06) {
      diagnostics.push({
        code: "rim-visibility",
        severity: "info",
        channel: "specular-catchlight",
        metric: `alpha ${Math.round(rimColor.a * 100)}%`,
        message: {
          zh: "静态高光丝边极微弱，卡片边界将主要依靠接触影与明度差区分",
          en: "Ultra-subtle specular rim; card boundaries will rely mainly on contact shadow and luminance contrast",
        },
      });
    }
  }

  if (snapshot.blurPx !== undefined && Number.isFinite(snapshot.blurPx) && snapshot.blurPx > 28) {
    diagnostics.push({
      code: "backdrop-budget",
      severity: "hint",
      channel: "substrate-refraction",
      metric: `${Math.round(snapshot.blurPx)}px`,
      message: {
        zh: `背景模糊半径 ${Math.round(snapshot.blurPx)}px 较大，低功耗设备上可能增加合成开销`,
        en: `Backdrop blur radius ${Math.round(snapshot.blurPx)}px is high and may increase compositing cost on low-power GPUs`,
      },
    });
  }

  return diagnostics;
}
