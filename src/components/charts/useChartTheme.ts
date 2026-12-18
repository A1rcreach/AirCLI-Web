import { useMemo } from "react";
import { useTheme } from "../../theme/theme-context";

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
  dawn: string;
  tooltipBg: string;
  tooltipBorder: string;
}

function cssVar(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

/**
 * 动态读取 tokens.css 的语义 CSS 变量，保证 ECharts Canvas 与 dark / light / glass 三套主题完全融合，且零字面量色值耦合。
 */
export function useChartTheme(): ChartTheme {
  const { theme } = useTheme();
  return useMemo<ChartTheme>(() => {
    void theme;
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
      dawn: cssVar("--color-decor-warm", "currentColor"),
      tooltipBg: cssVar("--color-bg-overlay", "Canvas"),
      tooltipBorder: cssVar("--color-border-default", "CanvasText"),
    };
  }, [theme]);
}
