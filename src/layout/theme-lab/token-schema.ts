import type { ThemeName } from "../../theme/types";

/**
 * 第 1 层：令牌 Schema 与实时基准读取层（单一真相源）。
 * 所有令牌均 1:1 映射自 src/styles/tokens.css 与 src/theme/packs/lumen/lumen-pack.css，
 * 基准值在运行时直接从 document.documentElement 的计算样式读取，不维护重复硬编码默认表。
 */

export type CssVarName = `--${string}`;
export type ScalarUnit = "" | "px" | "%" | "deg" | "ms";

export interface LocalizedText {
  readonly zh: string;
  readonly en: string;
}

export type StudioTabId = "color" | "light" | "geometry" | "contrast" | "presets";

export type TokenGroupId =
  | "accent"
  | "semantic-status"
  | "text"
  | "surface-bg"
  | "border-color"
  | "raw-palette"
  | "glass-surface"
  | "lighting"
  | "atmosphere"
  | "lumen-optics"
  | "border-geometry"
  | "motion";

export interface TokenGroupMeta {
  readonly id: TokenGroupId;
  readonly tab: Exclude<StudioTabId, "contrast" | "presets">;
  readonly label: LocalizedText;
  readonly description?: LocalizedText;
  /** 原始色阶默认折叠并需管理员一键解锁 */
  readonly guarded?: boolean;
}

interface TokenSpecBase {
  readonly name: CssVarName;
  readonly label: LocalizedText;
  readonly group: TokenGroupId;
  /** 省略表示全主题生效 */
  readonly themes?: readonly ThemeName[];
  /** 仅当浏览器/测试环境未计算出该变量时回退 */
  readonly fallback?: string;
}

export interface ColorTokenSpec extends TokenSpecBase {
  readonly kind: "color";
}

export interface ScalarTokenSpec<U extends ScalarUnit = ScalarUnit> extends TokenSpecBase {
  readonly kind: "scalar";
  readonly unit: U;
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

export interface SelectTokenSpec<V extends string = string> extends TokenSpecBase {
  readonly kind: "select";
  readonly options: readonly { readonly value: V; readonly label: LocalizedText }[];
}

export type TokenSpec = ColorTokenSpec | ScalarTokenSpec | SelectTokenSpec;

export type TokenOverrides = Readonly<Record<string, string>>;

export function pickText(text: LocalizedText, isZh: boolean): string {
  return isZh ? text.zh : text.en;
}

export const TOKEN_GROUPS: readonly TokenGroupMeta[] = [
  {
    id: "accent",
    tab: "color",
    label: { zh: "主强调与焦点色", en: "Accent & Focus" },
  },
  {
    id: "semantic-status",
    tab: "color",
    label: { zh: "语义状态色", en: "Semantic Status" },
  },
  {
    id: "text",
    tab: "color",
    label: { zh: "文字与前景色", en: "Typography & Ink" },
  },
  {
    id: "surface-bg",
    tab: "color",
    label: { zh: "画布与表面背景", en: "Canvas & Surfaces" },
  },
  {
    id: "border-color",
    tab: "color",
    label: { zh: "描边与分割线", en: "Borders & Hairlines" },
  },
  {
    id: "raw-palette",
    tab: "color",
    label: { zh: "原始色阶（全局联动）", en: "Raw Palette (Global)" },
    description: {
      zh: "修改原始色阶可能影响多个主题或全局多处引用；解锁后可自由微调。",
      en: "Editing raw palette tokens affects multiple downstream references. Unlock to fine-tune.",
    },
    guarded: true,
  },
  {
    id: "glass-surface",
    tab: "light",
    label: { zh: "玻璃模糊与饱和度", en: "Glass & Blur" },
  },
  {
    id: "lighting",
    tab: "light",
    label: { zh: "光源与交互高光", en: "Lighting & Specular" },
  },
  {
    id: "atmosphere",
    tab: "light",
    label: { zh: "光场、颗粒与晕影", en: "Atmosphere & Film" },
  },
  {
    id: "lumen-optics",
    tab: "light",
    label: { zh: "曜光主题光学", en: "Lumen Optics" },
  },
  {
    id: "border-geometry",
    tab: "geometry",
    label: { zh: "圆角与卡片描边渐变", en: "Radius & Rim Stops" },
  },
  {
    id: "motion",
    tab: "geometry",
    label: { zh: "动效节奏时长", en: "Motion Timing" },
  },
];

export const TOKEN_GROUP_MAP: Readonly<Record<TokenGroupId, TokenGroupMeta>> = Object.fromEntries(
  TOKEN_GROUPS.map((g) => [g.id, g]),
) as Record<TokenGroupId, TokenGroupMeta>;

const BLEND_MODES = [
  { value: "normal", label: { zh: "正常 (normal)", en: "normal" } },
  { value: "overlay", label: { zh: "叠加 (overlay)", en: "overlay" } },
  { value: "multiply", label: { zh: "正片叠底 (multiply)", en: "multiply" } },
  { value: "screen", label: { zh: "滤色 (screen)", en: "screen" } },
  { value: "soft-light", label: { zh: "柔光 (soft-light)", en: "soft-light" } },
] as const;

export const STUDIO_TOKENS: readonly TokenSpec[] = [
  // ── 色彩：主强调 ─────────────────────────────────────────────
  { name: "--color-accent-solid", label: { zh: "主强调填充", en: "Accent Solid" }, group: "accent", kind: "color" },
  { name: "--color-accent-solid-hover", label: { zh: "主强调悬停", en: "Accent Solid Hover" }, group: "accent", kind: "color" },
  { name: "--color-accent-text", label: { zh: "强调文字", en: "Accent Text" }, group: "accent", kind: "color" },
  { name: "--color-accent-text-hover", label: { zh: "强调文字悬停", en: "Accent Text Hover" }, group: "accent", kind: "color" },
  { name: "--color-accent-tint", label: { zh: "强调柔和底", en: "Accent Tint" }, group: "accent", kind: "color" },
  { name: "--color-accent-glow", label: { zh: "强调光晕", en: "Accent Glow" }, group: "accent", kind: "color" },
  { name: "--color-focus", label: { zh: "焦点环颜色", en: "Focus Ring" }, group: "accent", kind: "color" },
  { name: "--color-decor-warm", label: { zh: "暖调装饰过渡色", en: "Warm Decor" }, group: "accent", kind: "color" },

  // ── 色彩：语义状态 ───────────────────────────────────────────
  { name: "--color-success", label: { zh: "成功状态色", en: "Success" }, group: "semantic-status", kind: "color" },
  { name: "--color-success-tint", label: { zh: "成功柔和底", en: "Success Tint" }, group: "semantic-status", kind: "color" },
  { name: "--color-warning", label: { zh: "警告状态色", en: "Warning" }, group: "semantic-status", kind: "color" },
  { name: "--color-warning-tint", label: { zh: "警告柔和底", en: "Warning Tint" }, group: "semantic-status", kind: "color" },
  { name: "--color-danger", label: { zh: "危险状态色", en: "Danger" }, group: "semantic-status", kind: "color" },
  { name: "--color-danger-solid", label: { zh: "危险填充色", en: "Danger Solid" }, group: "semantic-status", kind: "color" },
  { name: "--color-danger-tint", label: { zh: "危险柔和底", en: "Danger Tint" }, group: "semantic-status", kind: "color" },
  { name: "--color-info", label: { zh: "信息状态色", en: "Info" }, group: "semantic-status", kind: "color" },
  { name: "--color-info-tint", label: { zh: "信息柔和底", en: "Info Tint" }, group: "semantic-status", kind: "color" },

  // ── 色彩：文字与前景 ─────────────────────────────────────────
  { name: "--color-text-primary", label: { zh: "主正文", en: "Primary Text" }, group: "text", kind: "color" },
  { name: "--color-text-secondary", label: { zh: "次正文", en: "Secondary Text" }, group: "text", kind: "color" },
  { name: "--color-text-tertiary", label: { zh: "辅助说明文字", en: "Tertiary Text" }, group: "text", kind: "color" },
  { name: "--color-text-disabled", label: { zh: "禁用文字", en: "Disabled Text" }, group: "text", kind: "color" },
  { name: "--color-text-on-accent", label: { zh: "强调按钮字色", en: "Text on Accent" }, group: "text", kind: "color" },
  { name: "--color-text-on-danger", label: { zh: "危险按钮字色", en: "Text on Danger" }, group: "text", kind: "color" },

  // ── 色彩：背景与表面 ─────────────────────────────────────────
  { name: "--color-bg-page", label: { zh: "页面底色", en: "Page Background" }, group: "surface-bg", kind: "color" },
  { name: "--color-bg-stage", label: { zh: "舞台底色", en: "Stage Background" }, group: "surface-bg", kind: "color" },
  { name: "--color-bg-surface", label: { zh: "常规表面", en: "Surface Background" }, group: "surface-bg", kind: "color" },
  { name: "--color-bg-raised", label: { zh: "抬升表面", en: "Raised Surface" }, group: "surface-bg", kind: "color" },
  { name: "--color-bg-overlay", label: { zh: "浮层底色", en: "Overlay Base" }, group: "surface-bg", kind: "color" },
  { name: "--color-bg-inset", label: { zh: "内凹槽底色", en: "Inset Background" }, group: "surface-bg", kind: "color" },
  { name: "--color-bg-hover", label: { zh: "悬停态底色", en: "Hover Tint" }, group: "surface-bg", kind: "color" },
  { name: "--color-bg-selected", label: { zh: "选中态底色", en: "Selected Tint" }, group: "surface-bg", kind: "color" },
  { name: "--card-bg", label: { zh: "卡片表面", en: "Card Surface" }, group: "surface-bg", kind: "color" },
  { name: "--overlay-bg", label: { zh: "玻璃浮层表面", en: "Overlay Glass" }, group: "surface-bg", kind: "color" },
  { name: "--input-bg", label: { zh: "输入框底色", en: "Input Surface" }, group: "surface-bg", kind: "color" },
  { name: "--scrim-bg", label: { zh: "遮罩幕布", en: "Scrim Backdrop" }, group: "surface-bg", kind: "color" },

  // ── 色彩：边框与分割线 ───────────────────────────────────────
  { name: "--color-border-subtle", label: { zh: "极细分割线", en: "Subtle Border" }, group: "border-color", kind: "color" },
  { name: "--color-border-default", label: { zh: "默认描边", en: "Default Border" }, group: "border-color", kind: "color" },
  { name: "--color-border-strong", label: { zh: "强描边", en: "Strong Border" }, group: "border-color", kind: "color" },
  { name: "--color-border-highlight", label: { zh: "高光丝边", en: "Highlight Rim" }, group: "border-color", kind: "color" },
  { name: "--card-border", label: { zh: "卡片描边", en: "Card Border" }, group: "border-color", kind: "color" },
  { name: "--card-border-hover", label: { zh: "卡片悬停描边", en: "Card Hover Border" }, group: "border-color", kind: "color" },
  { name: "--overlay-border", label: { zh: "浮层描边", en: "Overlay Border" }, group: "border-color", kind: "color" },

  // ── 色彩：原始色阶（默认锁定，可一键解锁）──────────────────────
  { name: "--raw-aurora-600", label: { zh: "极光蓝 600", en: "Aurora 600" }, group: "raw-palette", kind: "color" },
  { name: "--raw-aurora-700", label: { zh: "极光蓝 700", en: "Aurora 700" }, group: "raw-palette", kind: "color" },
  { name: "--raw-nebula-400", label: { zh: "星云紫 400", en: "Nebula 400" }, group: "raw-palette", kind: "color" },
  { name: "--raw-nebula-500", label: { zh: "星云紫 500", en: "Nebula 500" }, group: "raw-palette", kind: "color" },
  { name: "--raw-indigo-400", label: { zh: "靛青 400", en: "Indigo 400" }, group: "raw-palette", kind: "color" },
  { name: "--raw-indigo-500", label: { zh: "靛青 500", en: "Indigo 500" }, group: "raw-palette", kind: "color" },
  { name: "--raw-frost-100", label: { zh: "霜白 100", en: "Frost 100" }, group: "raw-palette", kind: "color" },
  { name: "--raw-frost-200", label: { zh: "霜蓝 200", en: "Frost 200" }, group: "raw-palette", kind: "color" },
  { name: "--raw-frost-300", label: { zh: "霜蓝 300", en: "Frost 300" }, group: "raw-palette", kind: "color" },
  { name: "--raw-daylight-ice", label: { zh: "日光冰蓝", en: "Daylight Ice" }, group: "raw-palette", kind: "color" },
  { name: "--raw-dawn-rose", label: { zh: "晨光玫粉", en: "Dawn Rose" }, group: "raw-palette", kind: "color" },
  { name: "--raw-pearl-white", label: { zh: "珍珠白", en: "Pearl White" }, group: "raw-palette", kind: "color" },
  { name: "--raw-midnight-navy", label: { zh: "午夜深蓝", en: "Midnight Navy" }, group: "raw-palette", kind: "color" },
  { name: "--raw-obsidian-0", label: { zh: "黑曜石 0", en: "Obsidian 0" }, group: "raw-palette", kind: "color" },
  { name: "--raw-obsidian-1", label: { zh: "黑曜石 1", en: "Obsidian 1" }, group: "raw-palette", kind: "color" },
  { name: "--raw-obsidian-2", label: { zh: "黑曜石 2", en: "Obsidian 2" }, group: "raw-palette", kind: "color" },
  { name: "--raw-obsidian-3", label: { zh: "黑曜石 3", en: "Obsidian 3" }, group: "raw-palette", kind: "color" },
  { name: "--raw-obsidian-4", label: { zh: "黑曜石 4", en: "Obsidian 4" }, group: "raw-palette", kind: "color" },
  { name: "--raw-ok-dark", label: { zh: "暗色成功原色", en: "OK Dark" }, group: "raw-palette", kind: "color" },
  { name: "--raw-warn-dark", label: { zh: "暗色警告原色", en: "Warn Dark" }, group: "raw-palette", kind: "color" },
  { name: "--raw-bad-dark", label: { zh: "暗色危险原色", en: "Bad Dark" }, group: "raw-palette", kind: "color" },
  { name: "--raw-ok-light", label: { zh: "浅色成功原色", en: "OK Light" }, group: "raw-palette", kind: "color" },
  { name: "--raw-warn-light", label: { zh: "浅色警告原色", en: "Warn Light" }, group: "raw-palette", kind: "color" },
  { name: "--raw-bad-light", label: { zh: "浅色危险原色", en: "Bad Light" }, group: "raw-palette", kind: "color" },
  { name: "--raw-info-light", label: { zh: "浅色信息原色", en: "Info Light" }, group: "raw-palette", kind: "color" },

  // ── 光影：玻璃模糊与饱和度 ────────────────────────────────────
  { name: "--surface-blur", label: { zh: "表面模糊", en: "Surface Blur" }, group: "glass-surface", kind: "scalar", unit: "px", min: 0, max: 40, step: 1 },
  { name: "--overlay-blur", label: { zh: "浮层模糊", en: "Overlay Blur" }, group: "glass-surface", kind: "scalar", unit: "px", min: 0, max: 60, step: 1 },
  { name: "--scrim-blur", label: { zh: "遮罩模糊", en: "Scrim Blur" }, group: "glass-surface", kind: "scalar", unit: "px", min: 0, max: 20, step: 0.5 },
  { name: "--overlay-saturate", label: { zh: "浮层饱和度", en: "Overlay Saturate" }, group: "glass-surface", kind: "scalar", unit: "", min: 0.5, max: 3, step: 0.05 },
  { name: "--blur-sm", label: { zh: "小半径模糊", en: "Blur SM" }, group: "glass-surface", kind: "scalar", unit: "px", min: 0, max: 24, step: 1 },
  { name: "--blur-md", label: { zh: "中半径模糊", en: "Blur MD" }, group: "glass-surface", kind: "scalar", unit: "px", min: 0, max: 40, step: 1 },
  { name: "--blur-saturate", label: { zh: "全局玻璃饱和度", en: "Glass Saturate" }, group: "glass-surface", kind: "scalar", unit: "", min: 0.5, max: 3, step: 0.05 },

  // ── 光影：光源与高光交互 ─────────────────────────────────────
  { name: "--border-gradient-card-angle", label: { zh: "卡片描边受光角", en: "Card Rim Angle" }, group: "lighting", kind: "scalar", unit: "deg", min: 0, max: 360, step: 1 },
  { name: "--light-follow", label: { zh: "跟随光晕色", en: "Pointer Light" }, group: "lighting", kind: "color" },
  { name: "--light-ripple-core", label: { zh: "涟漪核心高光", en: "Ripple Core" }, group: "lighting", kind: "color" },
  { name: "--light-ripple-edge", label: { zh: "涟漪外缘光晕", en: "Ripple Edge" }, group: "lighting", kind: "color" },
  { name: "--horizon-glow-color", label: { zh: "地平线柔光", en: "Horizon Glow" }, group: "lighting", kind: "color" },
  { name: "--horizon-line-color", label: { zh: "地平线锋线", en: "Horizon Line" }, group: "lighting", kind: "color" },
  { name: "--brand-edge-glow", label: { zh: "品牌边缘发光", en: "Brand Edge Glow" }, group: "lighting", kind: "color" },
  { name: "--brand-star-glow", label: { zh: "星芒高亮光晕", en: "Brand Star Glow" }, group: "lighting", kind: "color" },

  // ── 光影：氛围、颗粒与晕影 ───────────────────────────────────
  { name: "--stage-aurora-svg-opacity", label: { zh: "舞台光带透明度", en: "Aurora Opacity" }, group: "atmosphere", kind: "scalar", unit: "", min: 0, max: 1, step: 0.01 },
  { name: "--brand-noise-opacity", label: { zh: "品牌噪点强度", en: "Brand Noise" }, group: "atmosphere", kind: "scalar", unit: "", min: 0, max: 0.2, step: 0.002 },
  { name: "--brand-contour-opacity", label: { zh: "等高线透明度", en: "Contour Opacity" }, group: "atmosphere", kind: "scalar", unit: "", min: 0, max: 0.3, step: 0.005 },
  { name: "--ac-grain-opacity", label: { zh: "胶片颗粒强度", en: "Film Grain" }, group: "atmosphere", kind: "scalar", unit: "", min: 0, max: 0.2, step: 0.002, fallback: "0.022" },
  { name: "--ac-grain-blend", label: { zh: "胶片颗粒混合模式", en: "Grain Blend" }, group: "atmosphere", kind: "select", options: BLEND_MODES, fallback: "multiply" },
  { name: "--ac-vignette-edge", label: { zh: "暗角边缘色", en: "Vignette Edge" }, group: "atmosphere", kind: "color" },
  { name: "--ac-vignette-spread", label: { zh: "暗角扩散范围", en: "Vignette Spread" }, group: "atmosphere", kind: "scalar", unit: "%", min: 0, max: 100, step: 1, fallback: "68%" },

  // ── 光影：曜光主题专属光学 ───────────────────────────────────
  { name: "--lumen-light-angle", label: { zh: "曜光主光角", en: "Lumen Angle" }, group: "lumen-optics", kind: "scalar", unit: "deg", min: 0, max: 360, step: 1, themes: ["lumen"] },
  { name: "--lumen-light-x", label: { zh: "光源方向 X", en: "Light Vector X" }, group: "lumen-optics", kind: "scalar", unit: "", min: -1, max: 1, step: 0.01, themes: ["lumen"] },
  { name: "--lumen-light-y", label: { zh: "光源方向 Y", en: "Light Vector Y" }, group: "lumen-optics", kind: "scalar", unit: "", min: -1, max: 1, step: 0.01, themes: ["lumen"] },
  { name: "--lumen-fresnel-strength", label: { zh: "微菲涅尔强度", en: "Fresnel Strength" }, group: "lumen-optics", kind: "scalar", unit: "", min: 0, max: 1, step: 0.01, themes: ["lumen"] },
  { name: "--lumen-transmit-color", label: { zh: "透射主色", en: "Transmit Cool" }, group: "lumen-optics", kind: "color", themes: ["lumen"] },
  { name: "--lumen-transmit-warm", label: { zh: "透射暖色", en: "Transmit Warm" }, group: "lumen-optics", kind: "color", themes: ["lumen"] },
  { name: "--lumen-transmit-distance", label: { zh: "透射阴影距离", en: "Transmit Distance" }, group: "lumen-optics", kind: "scalar", unit: "px", min: 0, max: 48, step: 1, themes: ["lumen"] },
  { name: "--lumen-transmit-blur", label: { zh: "透射阴影模糊", en: "Transmit Blur" }, group: "lumen-optics", kind: "scalar", unit: "px", min: 0, max: 80, step: 1, themes: ["lumen"] },
  { name: "--lumen-lens-saturate", label: { zh: "透镜色散饱和", en: "Lens Saturate" }, group: "lumen-optics", kind: "scalar", unit: "%", min: 50, max: 250, step: 5, themes: ["lumen"] },

  // ── 几何与描边：圆角与渐变停点 ────────────────────────────────
  { name: "--radius-xs", label: { zh: "圆角 XS", en: "Radius XS" }, group: "border-geometry", kind: "scalar", unit: "px", min: 0, max: 12, step: 1 },
  { name: "--radius-sm", label: { zh: "圆角 SM", en: "Radius SM" }, group: "border-geometry", kind: "scalar", unit: "px", min: 0, max: 16, step: 1 },
  { name: "--radius-md", label: { zh: "圆角 MD", en: "Radius MD" }, group: "border-geometry", kind: "scalar", unit: "px", min: 0, max: 20, step: 1 },
  { name: "--radius-lg", label: { zh: "圆角 LG", en: "Radius LG" }, group: "border-geometry", kind: "scalar", unit: "px", min: 0, max: 28, step: 1 },
  { name: "--radius-xl", label: { zh: "圆角 XL", en: "Radius XL" }, group: "border-geometry", kind: "scalar", unit: "px", min: 0, max: 36, step: 1 },
  { name: "--border-gradient-card-stop-1", label: { zh: "卡片描边停点 1", en: "Card Rim Stop 1" }, group: "border-geometry", kind: "color" },
  { name: "--border-gradient-card-stop-2", label: { zh: "卡片描边停点 2", en: "Card Rim Stop 2" }, group: "border-geometry", kind: "color" },
  { name: "--border-gradient-card-stop-4", label: { zh: "卡片描边停点 4", en: "Card Rim Stop 4" }, group: "border-geometry", kind: "color" },
  { name: "--border-gradient-card-hover-stop-1", label: { zh: "悬停描边停点 1", en: "Hover Rim Stop 1" }, group: "border-geometry", kind: "color" },
  { name: "--border-gradient-card-hover-stop-2", label: { zh: "悬停描边停点 2", en: "Hover Rim Stop 2" }, group: "border-geometry", kind: "color" },

  // ── 动效节奏 ─────────────────────────────────────────────────
  { name: "--motion-duration-instant", label: { zh: "瞬时动效", en: "Instant Duration" }, group: "motion", kind: "scalar", unit: "ms", min: 0, max: 300, step: 10 },
  { name: "--motion-duration-fast", label: { zh: "快速动效", en: "Fast Duration" }, group: "motion", kind: "scalar", unit: "ms", min: 0, max: 400, step: 10 },
  { name: "--motion-duration-normal", label: { zh: "常规动效", en: "Normal Duration" }, group: "motion", kind: "scalar", unit: "ms", min: 0, max: 600, step: 10 },
  { name: "--motion-duration-slow", label: { zh: "舒缓动效", en: "Slow Duration" }, group: "motion", kind: "scalar", unit: "ms", min: 0, max: 800, step: 10 },
  { name: "--motion-stagger-step", label: { zh: "级联间隔", en: "Stagger Step" }, group: "motion", kind: "scalar", unit: "ms", min: 0, max: 120, step: 5 },
];

export const TOKEN_MAP: ReadonlyMap<string, TokenSpec> = new Map(
  STUDIO_TOKENS.map((t) => [t.name, t]),
);

export function tokensForTheme(theme: ThemeName): readonly TokenSpec[] {
  return STUDIO_TOKENS.filter((t) => !t.themes || t.themes.includes(theme));
}

export function tokensInGroup(theme: ThemeName, group: TokenGroupId): readonly TokenSpec[] {
  return tokensForTheme(theme).filter((t) => t.group === group);
}

export function parseScalarValue(raw: string): { readonly value: number; readonly unit: string } | null {
  const m = raw.trim().match(/^(-?\d+(?:\.\d+)?)([a-z%]*)$/i);
  if (!m) return null;
  const value = Number(m[1]);
  return Number.isFinite(value) ? { value, unit: m[2] ?? "" } : null;
}

export function formatScalarValue(value: number, unit: ScalarUnit | string): string {
  const rounded = Math.round(value * 1000) / 1000;
  return `${rounded}${unit}`;
}

/** 展开简单的 var(--foo) 引用（兼容未自动解析自定义属性的轻量 DOM/测试环境）。 */
function resolveVarReferences(rawMap: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  const resolveOne = (value: string, depth: number): string => {
    if (depth > 6) return value;
    const m = value.trim().match(/^var\(\s*(--[a-zA-Z0-9_-]+)(?:\s*,\s*(.+))?\s*\)$/);
    const refName = m?.[1];
    if (!refName) return value.trim();
    const target = rawMap[refName];
    if (target) return resolveOne(target, depth + 1);
    return m[2] ? resolveOne(m[2], depth + 1) : value.trim();
  };
  for (const [k, v] of Object.entries(rawMap)) {
    out[k] = resolveOne(v, 0);
  }
  return out;
}

/**
 * 读取当前主题下所有激活令牌的真实基准值：
 * 同步临时撤掉根元素上属于本工作台的行内覆盖，读取 getComputedStyle，再立刻还原行内覆盖（同帧零闪烁）。
 */
export function readThemeBaselines(
  tokens: readonly TokenSpec[],
  root: HTMLElement = document.documentElement,
): Record<string, string> {
  if (typeof getComputedStyle !== "function") return {};
  const names = tokens.map((t) => t.name);
  const saved: [string, string][] = [];
  for (const name of names) {
    const inline = root.style.getPropertyValue(name);
    if (inline) {
      saved.push([name, inline]);
      root.style.removeProperty(name);
    }
  }
  const computed = getComputedStyle(root);
  const raw: Record<string, string> = {};
  for (const token of tokens) {
    const val = computed.getPropertyValue(token.name).trim();
    raw[token.name] = val || token.fallback || "";
  }
  for (const [name, inline] of saved) {
    root.style.setProperty(name, inline);
  }
  return resolveVarReferences(raw);
}
