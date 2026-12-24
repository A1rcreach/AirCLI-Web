import type { ThemeName } from "../../theme/types";

/**
 * 主题实验面板的类型化光学令牌清单。
 * 数值的单一真相源仍是 tokens.css（曜光主题的 --lumen-* 在其主题包内声明）：
 * 面板只读取当前主题下的计算值作为基准，预览时在 <html> 行内覆盖，不写回任何源文件。
 */

export type OpticalUnit = "" | "px" | "%" | "deg";

interface OpticalTokenBase {
  readonly name: `--${string}`;
  readonly label: string;
  readonly group: OpticalGroup;
  /** 仅在这些主题下出现；省略表示所有主题 */
  readonly themes?: readonly ThemeName[];
  /** 主题未声明该令牌时，样式里 var() 使用的回退值 */
  readonly fallback?: string;
}

export type OpticalGroup = "blur" | "atmosphere" | "light" | "lumen";

export interface ScalarOpticalToken extends OpticalTokenBase {
  readonly kind: "scalar";
  readonly unit: OpticalUnit;
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

export interface ColorOpticalToken extends OpticalTokenBase {
  readonly kind: "color";
}

export type OpticalToken = ScalarOpticalToken | ColorOpticalToken;

/** 默认锁定：原始色阶与文字颜色，只读展示，面板不提供修改入口。 */
export interface LockedToken {
  readonly name: `--${string}`;
  readonly label: string;
  readonly reason: "raw-palette" | "text-color";
}

export const OPTICAL_GROUPS: Readonly<Record<OpticalGroup, string>> = {
  blur: "模糊与饱和",
  atmosphere: "颗粒、暗角与光场",
  light: "描边与受光",
  lumen: "曜光主题光学",
};

export const OPTICAL_TOKENS: readonly OpticalToken[] = [
  { name: "--surface-blur", label: "表面模糊", group: "blur", kind: "scalar", unit: "px", min: 0, max: 40, step: 1 },
  { name: "--overlay-blur", label: "浮层模糊", group: "blur", kind: "scalar", unit: "px", min: 0, max: 60, step: 1 },
  { name: "--scrim-blur", label: "遮罩模糊", group: "blur", kind: "scalar", unit: "px", min: 0, max: 20, step: 0.5 },
  { name: "--overlay-saturate", label: "浮层饱和度", group: "blur", kind: "scalar", unit: "", min: 0.5, max: 3, step: 0.05 },
  { name: "--stage-aurora-svg-opacity", label: "舞台光带不透明度", group: "atmosphere", kind: "scalar", unit: "", min: 0, max: 1, step: 0.01 },
  { name: "--brand-noise-opacity", label: "品牌噪点不透明度", group: "atmosphere", kind: "scalar", unit: "", min: 0, max: 0.2, step: 0.002 },
  { name: "--brand-contour-opacity", label: "等高线不透明度", group: "atmosphere", kind: "scalar", unit: "", min: 0, max: 0.3, step: 0.005 },
  { name: "--ac-grain-opacity", label: "胶片颗粒不透明度", group: "atmosphere", kind: "scalar", unit: "", min: 0, max: 0.2, step: 0.002, fallback: "0.03" },
  { name: "--ac-vignette-spread", label: "暗角扩散", group: "atmosphere", kind: "scalar", unit: "%", min: 0, max: 100, step: 1, fallback: "64%" },
  { name: "--border-gradient-card-angle", label: "卡片描边受光角度", group: "light", kind: "scalar", unit: "deg", min: 0, max: 360, step: 1 },
  { name: "--lumen-light-x", label: "光源方向 X", group: "lumen", kind: "scalar", unit: "", min: -1, max: 1, step: 0.01, themes: ["lumen"] },
  { name: "--lumen-light-y", label: "光源方向 Y", group: "lumen", kind: "scalar", unit: "", min: -1, max: 1, step: 0.01, themes: ["lumen"] },
  { name: "--lumen-fresnel-strength", label: "微菲涅尔边缘强度", group: "lumen", kind: "scalar", unit: "", min: 0, max: 1, step: 0.01, themes: ["lumen"] },
  { name: "--lumen-transmit-distance", label: "透射阴影距离", group: "lumen", kind: "scalar", unit: "px", min: 0, max: 48, step: 1, themes: ["lumen"] },
  { name: "--lumen-transmit-blur", label: "透射阴影模糊", group: "lumen", kind: "scalar", unit: "px", min: 0, max: 80, step: 1, themes: ["lumen"] },
  { name: "--lumen-transmit-color", label: "透射阴影主色", group: "lumen", kind: "color", themes: ["lumen"] },
  { name: "--lumen-transmit-warm", label: "透射阴影暖色", group: "lumen", kind: "color", themes: ["lumen"] },
];

export const LOCKED_TOKENS: readonly LockedToken[] = [
  { name: "--color-text-primary", label: "主文字", reason: "text-color" },
  { name: "--color-text-secondary", label: "次文字", reason: "text-color" },
  { name: "--color-text-tertiary", label: "三级文字", reason: "text-color" },
  { name: "--raw-daylight-ice", label: "原始色阶 · 冰川青", reason: "raw-palette" },
  { name: "--raw-frost-300", label: "原始色阶 · 冰霜", reason: "raw-palette" },
];

export function tokensForTheme(theme: ThemeName): readonly OpticalToken[] {
  return OPTICAL_TOKENS.filter((t) => !t.themes || t.themes.includes(theme));
}

export interface ParsedScalar {
  readonly value: number;
  readonly unit: OpticalUnit;
}

/** 解析 px / % / deg / 纯数字；其他形态（如未解析的 var()、calc）返回 null，面板按只读显示。 */
export function parseScalar(raw: string): ParsedScalar | null {
  const m = /^\s*(-?\d*\.?\d+)(px|%|deg)?\s*$/.exec(raw);
  if (!m) return null;
  return { value: Number(m[1]), unit: (m[2] ?? "") as OpticalUnit };
}

export function formatScalar(value: number, unit: OpticalUnit): string {
  const rounded = Math.round(value * 1000) / 1000;
  return `${rounded}${unit}`;
}

export type TokenOverrides = Readonly<Record<string, string>>;

/** 导出可直接贴回 tokens.css 对应主题块的差异。 */
export function exportTokenDiff(theme: ThemeName, overrides: TokenOverrides, baseline: TokenOverrides): string {
  const entries = Object.entries(overrides).filter(([name, value]) => baseline[name] !== value);
  if (entries.length === 0) return `/* ${theme}：没有改动 */`;
  const selector = theme === "dark" ? ':root,\n[data-theme="dark"]' : `[data-theme="${theme}"]`;
  return `${selector} {
${entries.map(([name, value]) => `  ${name}: ${value};`).join("\n")}
}
`;
}
