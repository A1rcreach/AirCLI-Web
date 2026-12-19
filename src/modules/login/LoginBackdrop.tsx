import { useId, useMemo } from "react";
import { contourPaths } from "./contours";

const VIEW_W = 1440;
const VIEW_H = 900;

/**
 * 登录舞台深空极光背景：
 * 多层极光流光场 + 轨道星环 + 柔光等高线景深 + 贴底地平线微光 + 微胶片噪点；全部消费 --brand-* / --material-* 令牌。
 */
export function LoginBackdrop() {
  const id = useId().replace(/:/g, "");
  const rings = useMemo(() => contourPaths({ cx: 1130, cy: 1010, count: 62, gap: 28 }), []);

  return (
    <div aria-hidden data-surface="login-backdrop" className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* 主题极光场 */}
      <div className="absolute inset-0 surface-stage" />
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(54% 48% at 14% 12%, var(--material-glow-color), transparent 70%), radial-gradient(44% 46% at 88% 82%, var(--material-glow-secondary), transparent 72%)",
        }}
      />

      {/* 等高线 + 轨道弧光 */}
      <svg className="absolute inset-0 size-full" viewBox={"0 0 " + VIEW_W + " " + VIEW_H} preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id={id + "lit"} cx="0.72" cy="0.48" r="0.46">
            <stop offset="0" stopColor="white" stopOpacity="1" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
          </radialGradient>
          <mask id={id + "mask"} maskUnits="userSpaceOnUse" x="0" y="0" width={VIEW_W} height={VIEW_H}>
            <rect width={VIEW_W} height={VIEW_H} fill={"url(#" + id + "lit)"} />
          </mask>
          <linearGradient id={id + "arc"} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--brand-ribbon-start)" stopOpacity="0.05" />
            <stop offset="50%" stopColor="var(--brand-highlight)" stopOpacity="0.42" />
            <stop offset="100%" stopColor="var(--brand-ribbon-end)" stopOpacity="0.05" />
          </linearGradient>
        </defs>

        <g fill="none" strokeWidth="1" className="text-fg" stroke="currentColor" style={{ strokeOpacity: "var(--brand-contour-opacity)" }}>
          {rings.map((d, i) => (
            <path key={i} d={d} vectorEffect="non-scaling-stroke" />
          ))}
        </g>

        <g fill="none" strokeWidth="1.1" stroke="var(--brand-highlight)" strokeOpacity="0.24" mask={"url(#" + id + "mask)"}>
          {rings.map((d, i) => (
            <path key={i} d={d} vectorEffect="non-scaling-stroke" />
          ))}
        </g>

        {/* 电影感倾斜轨道弧 */}
        <ellipse
          cx="760"
          cy="470"
          rx="680"
          ry="220"
          transform="rotate(-14 760 470)"
          fill="none"
          stroke={"url(#" + id + "arc)"}
          strokeWidth="1.25"
        />
        <ellipse
          cx="760"
          cy="470"
          rx="520"
          ry="165"
          transform="rotate(-14 760 470)"
          fill="none"
          stroke="var(--brand-orbit-line)"
          strokeOpacity="0.5"
          strokeDasharray="6 10"
          strokeWidth="1"
        />
      </svg>

      {/* 四角景深压暗 + 胶片微噪 */}
      <div className="absolute inset-0 bg-[radial-gradient(118%_92%_at_58%_45%,transparent_52%,var(--color-bg-page)_100%)] opacity-75" />
      {/* 克制地平线微光：贴底发丝光线 + 极淡地平辉光 */}
      <div className="horizon-glow" />
      <div className="absolute inset-0 material-noise" />
    </div>
  );
}
