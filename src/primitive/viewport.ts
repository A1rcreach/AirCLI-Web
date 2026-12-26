/** 与 tokens.css 中 @theme 的 --breakpoint-* 一致，由 tokens.test.ts 检查 */
export const BREAKPOINTS = { narrow: 640, compact: 960, inspector: 1280, wide: 1600 } as const;

/** 矮视口（手机横屏等）的高度上限：与 app.css 的 short 变体一致 */
export const SHORT_VIEWPORT = 560;
