/** 主题：只切换 <html data-theme>，组件代码不感知主题。取值来自配置项 ui.theme：system / dark / light / glass，system 按系统偏好落到 dark 或 light。 */
export const THEMES = ["dark", "light", "glass"] as const;
export type ThemeName = (typeof THEMES)[number];
export const DEFAULT_THEME: ThemeName = "dark";

export function isThemeName(value: unknown): value is ThemeName {
  return typeof value === "string" && (THEMES as readonly string[]).includes(value);
}

/** ui.theme 的值 → 实际主题（system 看系统是否偏好深色）。 */
export function themeFromSetting(value: string, systemDark = true): ThemeName {
  if (value === "system") return systemDark ? "dark" : "light";
  return isThemeName(value) ? value : DEFAULT_THEME;
}

export function applyTheme(theme: ThemeName, root: HTMLElement = document.documentElement): void {
  root.dataset.theme = theme;
}
