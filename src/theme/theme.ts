/** 主题：只切换 <html data-theme>，组件代码不感知主题。默认深色。 */
export const THEMES = ["dark", "light", "glass"] as const;
export type ThemeName = (typeof THEMES)[number];
export const DEFAULT_THEME: ThemeName = "dark";
export const THEME_STORAGE_KEY = "aircreach.theme";

export function isThemeName(value: unknown): value is ThemeName {
  return typeof value === "string" && (THEMES as readonly string[]).includes(value);
}

export function readStoredTheme(storage: Pick<Storage, "getItem"> | undefined): ThemeName {
  const stored = storage?.getItem(THEME_STORAGE_KEY);
  return isThemeName(stored) ? stored : DEFAULT_THEME;
}

export function applyTheme(theme: ThemeName, root: HTMLElement = document.documentElement): void {
  root.dataset.theme = theme;
}
