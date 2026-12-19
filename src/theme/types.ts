import type { ButtonHTMLAttributes, ComponentType, HTMLAttributes, ReactNode, Ref } from "react";

/** 主题引擎公开类型契约：集中声明外观、材质管线、舞台光影、动效性格、声景预设与 Tier C 受控皮肤接口。 */

export const THEMES = ["light", "dark", "glass", "violet", "slate"] as const;
export type ThemeName = (typeof THEMES)[number];

export type ColorScheme = "dark" | "light";

/** 表面材质模式：solid 为实色基底，frosted 为多层模糊玻璃，refractive 为阶段 3 预留的光学折射管线。 */
export type SurfaceMode = "solid" | "frosted" | "refractive";

/** 材质渲染降级档位：0 = 实色/减弱透明降级，1 = 标准光学模糊玻璃，2 = 运行时能力探测折射玻璃。 */
export type MaterialTier = 0 | 1 | 2;

export type StageAmbient = "aurora" | "daylight" | "none";

export interface StagePreset {
  readonly ambient: StageAmbient;
  readonly grain: boolean;
  readonly parallax: boolean;
  readonly lightFollow: boolean;
}

export type MotionPreset = "crisp" | "fluid" | "calm";

export type SoundscapePreset = "studio" | "glass" | "muted";

/** 全站语义表面角色：业务与壳层只声明角色，由主题材质管线映射具体渲染。 */
export type SurfaceRole = "chrome" | "canvas" | "panel" | "elevated" | "overlay";

export interface ThemeManifest {
  readonly id: ThemeName;
  readonly colorScheme: ColorScheme;
  readonly surfaceMode: SurfaceMode;
  readonly materialTierCap: MaterialTier;
  readonly stagePreset: StagePreset;
  readonly motionPreset: MotionPreset;
  readonly soundscapePreset: SoundscapePreset;
}

export type ButtonSkinVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSkinSize = "sm" | "md" | "lg";

/** Button 原语可替换皮肤契约：仅渲染视觉壳，禁用拦截、ARIA 与不可用提示由 Headless 层全权负责。 */
export interface ButtonSkinProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "part"> {
  readonly ref?: Ref<HTMLButtonElement>;
  readonly part: "button";
  readonly variant: ButtonSkinVariant;
  readonly size: ButtonSkinSize;
  readonly loading: boolean;
  readonly blocked: boolean;
  readonly defaultClassName: string;
  readonly [key: `data-${string}`]: string | undefined;
}

/** Card / SpotlightCard 原语可替换皮肤契约：仅渲染面板视觉壳。 */
export interface CardSkinProps extends Omit<HTMLAttributes<HTMLElement>, "part"> {
  readonly ref?: Ref<HTMLElement>;
  readonly surface: "panel";
  readonly part: "card" | "spotlight-card";
  readonly as: "section" | "article" | "div";
  readonly interactive: boolean;
  readonly defaultClassName: string;
  readonly [key: `data-${string}`]: string | undefined;
}

export type OverlayPart = "dropdown-menu" | "dialog";

/** 下拉菜单与对话框浮层可替换皮肤契约：Radix 焦点陷阱、键盘与 ARIA 仍由 Headless 原语经 asChild 绑定。 */
export interface OverlaySkinProps extends Omit<HTMLAttributes<HTMLDivElement>, "part"> {
  readonly ref?: Ref<HTMLDivElement>;
  readonly surface: "overlay";
  readonly part: OverlayPart;
  readonly width?: "sm" | "md" | "lg";
  readonly narrow?: boolean;
  readonly defaultClassName: string;
  readonly [key: `data-${string}`]: string | undefined;
}

/** 侧栏外框可替换皮肤契约。 */
export interface SidebarChromeSkinProps {
  readonly surface: "chrome";
  readonly part: "sidebar";
  readonly collapsed: boolean;
  readonly narrow: boolean;
  readonly ariaLabel: string;
  readonly defaultClassName: string;
  readonly children: ReactNode;
}

/** 顶栏外框可替换皮肤契约。 */
export interface TopbarChromeSkinProps {
  readonly surface: "chrome";
  readonly part: "topbar";
  readonly narrow: boolean;
  readonly defaultClassName: string;
  readonly children: ReactNode;
}

export interface StageRendererProps {
  readonly manifest: ThemeManifest;
  readonly materialTier: MaterialTier;
}

/** 主题专属独立背景舞台渲染器（挂载于 AppShell 底层，随主题切换动态加载/卸载）。 */
export type StageRenderer = ComponentType<StageRendererProps>;

/** 核心外壳与交互原语的可替换视觉皮肤映射。皮肤只消费语义 props，绝不接管权限、确认安全或业务逻辑。 */
export interface ThemeSkinMap {
  readonly button: ComponentType<ButtonSkinProps>;
  readonly card: ComponentType<CardSkinProps>;
  readonly overlay: ComponentType<OverlaySkinProps>;
  readonly sidebarChrome: ComponentType<SidebarChromeSkinProps>;
  readonly topbarChrome: ComponentType<TopbarChromeSkinProps>;
}

export type ThemeSkinSlot = keyof ThemeSkinMap;

/** 复杂主题按需懒加载运行时包：可提供独立背景舞台、原语视觉皮肤与挂载清理钩子。 */
export interface ThemeRuntimeBundle {
  readonly Stage?: StageRenderer;
  readonly skins?: Partial<ThemeSkinMap>;
  /** 运行时硬件能力探测：由懒加载主题包计算当前浏览器支持的最高材质档位。 */
  readonly probeMaterialTier?: (env: {
    readonly reducedTransparency: boolean;
    readonly reducedMotion: boolean;
  }) => MaterialTier;
  readonly onMount?: (() => () => void) | (() => void);
}

export interface ThemePlugin {
  readonly manifest: ThemeManifest;
  /** 基于动态 import() 的按需运行时加载器；常规纯 Token 主题省略此项，保持 0 KB 额外包体。 */
  readonly loadRuntime?: () => Promise<ThemeRuntimeBundle>;
}
