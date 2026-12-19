/**
 * 读取布局尺寸令牌的像素值，供弹簧宽度动画使用：motion 无法在两个 CSS 变量字符串之间插值，
 * 所以把 --layout-* 令牌解析成数值。读不到（jsdom、样式未加载）时退回令牌的默认像素值。
 */
export function layoutPx(token: string, fallback: number): number {
  try {
    if (typeof getComputedStyle !== "function") return fallback;
    const raw = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) && raw.endsWith("px") ? n : fallback;
  } catch {
    return fallback;
  }
}
