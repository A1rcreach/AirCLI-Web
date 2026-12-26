import { useMemo, useSyncExternalStore } from "react";

export interface ChartTheme {
  text: string;
  textMuted: string;
  gridLine: string;
  accent: string;
  accentSoft: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  warm: string;
  tooltipBg: string;
  tooltipBorder: string;
}

function cssVar(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function readDocumentThemeKey(): string {
  if (typeof document === "undefined") return "";
  const root = document.documentElement;
  return `${root.dataset.theme ?? ""}|${root.dataset.surfaceMode ?? ""}|${root.dataset.materialTier ?? ""}`;
}

function subscribeDocumentTheme(onChange: () => void): () => void {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
    return () => {};
  }
  const observer = new MutationObserver(() => onChange());
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "data-surface-mode", "data-material-tier"],
  });
  return () => observer.disconnect();
}

/**
 * 动态读取 tokens.css 的语义 CSS 变量，保证 ECharts Canvas 与各主题完全融合，
 * 且通过观测根元素 data-theme 属性保持组件库零主题上下文耦合。
 */
export function useChartTheme(): ChartTheme {
  const themeKey = useSyncExternalStore(subscribeDocumentTheme, readDocumentThemeKey, () => "");
  return useMemo<ChartTheme>(() => {
    void themeKey;
    return {
      text: cssVar("--color-text-primary", "currentColor"),
      textMuted: cssVar("--color-text-tertiary", "currentColor"),
      gridLine: cssVar("--color-border-subtle", "currentColor"),
      accent: cssVar("--color-accent-solid", "currentColor"),
      accentSoft: cssVar("--color-accent-tint", "transparent"),
      success: cssVar("--color-success", "currentColor"),
      warning: cssVar("--color-warning", "currentColor"),
      danger: cssVar("--color-danger", "currentColor"),
      info: cssVar("--color-info", "currentColor"),
      warm: cssVar("--color-decor-warm", "currentColor"),
      tooltipBg: cssVar("--color-bg-overlay", "Canvas"),
      tooltipBorder: cssVar("--color-border-default", "CanvasText"),
    };
  }, [themeKey]);
}
