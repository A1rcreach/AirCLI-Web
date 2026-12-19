import { useId } from "react";

/**
 * 登录舞台：轻量极光流体背景（纯 CSS 渐变网格 + SVG 丝绸极光丝带 + 星轨弧线 + 地平线微光 + 微噪点）。
 * 颜色全部来自 --login-* / --brand-* 语义令牌，五套主题各自赋值；丝带慢漂只动 transform / opacity。
 */

// 丝绸丝带：上缘曲线 + 下缘回程曲线围成的闭合带
const RIBBON_MAIN =
  "M-120 640 C 180 560, 360 380, 640 330 S 1120 250, 1560 90 L1560 196 C 1140 352, 900 424, 660 436 S 200 646, -120 742 Z";
const RIBBON_SHEEN = "M-120 690 C 180 610, 360 430, 640 382 S 1120 300, 1560 142";
const RIBBON_MAIN_EDGE = "M-120 640 C 180 560, 360 380, 640 330 S 1120 250, 1560 90";
const RIBBON_FAR =
  "M-120 300 C 220 250, 420 120, 760 90 S 1240 -20, 1560 -60 L1560 4 C 1220 50, 1000 170, 740 186 S 220 336, -120 384 Z";
const RIBBON_LOW =
  "M-120 880 C 260 820, 520 900, 860 800 S 1300 660, 1560 620 L1560 690 C 1300 730, 1120 866, 860 884 S 260 902, -120 946 Z";

export function LoginBackdrop() {
  const id = "lb" + useId().replace(/[^a-zA-Z0-9]/g, "");

  return (
    <div aria-hidden data-surface="login-backdrop" className="login-stage pointer-events-none absolute inset-0 overflow-hidden">
      {/* 渐变网格：大面积柔光，缓慢漂移 */}
      <div className="login-mesh login-mesh-a" />
      <div className="login-mesh login-mesh-b" />
      <div className="login-mesh login-mesh-c" />

      <svg className="absolute inset-0 size-full" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id={id + "main"} x1="0" y1="700" x2="1440" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="var(--login-ribbon-a)" stopOpacity="0" />
            <stop offset="0.32" stopColor="var(--login-ribbon-a)" stopOpacity="0.55" />
            <stop offset="0.66" stopColor="var(--login-ribbon-b)" stopOpacity="0.7" />
            <stop offset="1" stopColor="var(--login-ribbon-c)" stopOpacity="0.15" />
          </linearGradient>
          <linearGradient id={id + "far"} x1="0" y1="360" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="var(--login-ribbon-b)" stopOpacity="0" />
            <stop offset="0.5" stopColor="var(--login-ribbon-b)" stopOpacity="0.45" />
            <stop offset="1" stopColor="var(--login-ribbon-c)" stopOpacity="0.1" />
          </linearGradient>
          <linearGradient id={id + "low"} x1="0" y1="900" x2="1440" y2="640" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="var(--login-ribbon-c)" stopOpacity="0" />
            <stop offset="0.55" stopColor="var(--login-ribbon-a)" stopOpacity="0.4" />
            <stop offset="1" stopColor="var(--login-ribbon-b)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={id + "edge"} x1="0" y1="640" x2="1440" y2="90" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="var(--login-ribbon-edge)" stopOpacity="0" />
            <stop offset="0.45" stopColor="var(--login-ribbon-edge)" stopOpacity="0.7" />
            <stop offset="0.8" stopColor="var(--login-ribbon-edge)" stopOpacity="0.35" />
            <stop offset="1" stopColor="var(--login-ribbon-edge)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={id + "orbit"} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--login-orbit)" stopOpacity="0" />
            <stop offset="50%" stopColor="var(--login-orbit)" stopOpacity="0.9" />
            <stop offset="100%" stopColor="var(--login-orbit)" stopOpacity="0" />
          </linearGradient>
          <filter id={id + "soft"} x="-10%" y="-30%" width="120%" height="160%">
            <feGaussianBlur stdDeviation="16" />
          </filter>
          <filter id={id + "softer"} x="-10%" y="-30%" width="120%" height="160%">
            <feGaussianBlur stdDeviation="30" />
          </filter>
        </defs>

        {/* 远景丝带 */}
        <g className="login-silk login-silk-far" opacity="var(--login-silk-opacity)">
          <path d={RIBBON_FAR} fill={"url(#" + id + "far)"} filter={"url(#" + id + "softer)"} />
        </g>
        {/* 主丝带：柔光体 + 上缘发丝高光 */}
        <g className="login-silk login-silk-main" opacity="var(--login-silk-opacity)">
          <path d={RIBBON_MAIN} fill={"url(#" + id + "main)"} filter={"url(#" + id + "soft)"} />
          <path d={RIBBON_SHEEN} fill="none" stroke={"url(#" + id + "edge)"} strokeWidth="34" strokeOpacity="0.16" filter={"url(#" + id + "soft)"} />
          <path d={RIBBON_MAIN_EDGE} fill="none" stroke={"url(#" + id + "edge)"} strokeWidth="1.25" />
        </g>
        {/* 底部丝带 */}
        <g className="login-silk login-silk-low" opacity="var(--login-silk-opacity)">
          <path d={RIBBON_LOW} fill={"url(#" + id + "low)"} filter={"url(#" + id + "softer)"} />
        </g>

        {/* 星轨弧线：倾斜椭圆轨道，给舞台纵深 */}
        <g fill="none">
          <ellipse cx="720" cy="520" rx="820" ry="300" transform="rotate(-16 720 520)" stroke={"url(#" + id + "orbit)"} strokeWidth="1" />
          <ellipse
            cx="720"
            cy="520"
            rx="640"
            ry="232"
            transform="rotate(-16 720 520)"
            stroke="var(--login-orbit)"
            strokeOpacity="0.45"
            strokeDasharray="2 9"
            strokeWidth="1"
          />
        </g>
      </svg>

      {/* 四周景深压暗，聚焦中心舞台 */}
      <div className="login-vignette absolute inset-0" />
      <div className="horizon-glow" />
      <div className="absolute inset-0 material-noise" />
    </div>
  );
}
