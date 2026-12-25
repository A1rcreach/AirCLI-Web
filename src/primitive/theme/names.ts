/** 主题名与基础材质枚举单一真相源（零外部依赖叶模块，供 shader/theme/prefs 等多层共享而不引入环依赖）。 */
export const THEMES = ["light", "dark", "glass", "violet", "slate", "lumen"] as const;
export type ThemeName = (typeof THEMES)[number];

/** 表面材质模式：solid 为实色基底，frosted 为多层模糊玻璃，refractive 为光学折射管线。 */
export type SurfaceMode = "solid" | "frosted" | "refractive";

/** 材质渲染降级档位：0 = 实色/减弱透明降级，1 = 标准光学模糊玻璃，2 = 运行时能力探测折射玻璃。 */
export type MaterialTier = 0 | 1 | 2;
