import { useId, useMemo } from "react";
import { contourPaths } from "./contours";

/** 画布坐标：按 1440×900 设计，slice 铺满视口。山顶在右下、登录框后方偏下。 */
const VIEW_W = 1440;
const VIEW_H = 900;

/**
 * 登录页背景（brand.md 第 6 节的“等高线 + 冷暖双光”）：
 * 主题环境光打底；一组等高线，靠近登录框的一片被航迹青照亮；四周压暗收边。纯装饰，读屏忽略。
 */
export function LoginBackdrop() {
  const id = "lb" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const rings = useMemo(() => contourPaths({ cx: 1130, cy: 1010, count: 62, gap: 28 }), []);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 glow-ambient" />
      {/* 冷暖双光：航迹青在左上，破晓杏在右下（浅色主题由变量弱化） */}
      <div className="absolute inset-0 bg-[radial-gradient(42%_48%_at_8%_6%,var(--material-glow-color),transparent_70%),radial-gradient(34%_40%_at_96%_96%,var(--material-glow-secondary),transparent_72%)]" />
      <svg className="absolute inset-0 size-full" viewBox={"0 0 " + VIEW_W + " " + VIEW_H} preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id={id + "lit"} cx="0.72" cy="0.52" r="0.42">
            <stop offset="0" stopColor="#fff" stopOpacity="1" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <mask id={id + "mask"} maskUnits="userSpaceOnUse" x="0" y="0" width={VIEW_W} height={VIEW_H}>
            <rect width={VIEW_W} height={VIEW_H} fill={"url(#" + id + "lit)"} />
          </mask>
        </defs>
        <g fill="none" strokeWidth="1" className="text-fg" stroke="currentColor" style={{ strokeOpacity: "var(--brand-contour-opacity)" }}>
          {rings.map((d, i) => (
            <path key={i} d={d} vectorEffect="non-scaling-stroke" />
          ))}
        </g>
        <g fill="none" strokeWidth="1" stroke="var(--brand-contrail)" strokeOpacity="0.28" mask={"url(#" + id + "mask)"}>
          {rings.map((d, i) => (
            <path key={i} d={d} vectorEffect="non-scaling-stroke" />
          ))}
        </g>
      </svg>
      <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_60%_45%,transparent_55%,var(--color-bg-page)_100%)] opacity-70" />
      <div className="absolute inset-0 noise" />
    </div>
  );
}
