/** 主题：只切换 <html data-theme>，组件代码不感知主题。取值来自配置项 ui.theme：dark / light / glass。 */
export const THEMES = ["dark", "light", "glass"] as const;
export type ThemeName = (typeof THEMES)[number];
export const DEFAULT_THEME: ThemeName = "dark";

export function isThemeName(value: unknown): value is ThemeName {
  return typeof value === "string" && (THEMES as readonly string[]).includes(value);
}

/** ui.theme 的值 → 实际主题。 */
export function themeFromSetting(value: string): ThemeName {
  return isThemeName(value) ? value : DEFAULT_THEME;
}

export function applyTheme(theme: ThemeName, root: HTMLElement = document.documentElement): void {
  root.dataset.theme = theme;
}
