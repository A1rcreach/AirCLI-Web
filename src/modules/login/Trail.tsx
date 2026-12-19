import { useId } from "react";

/**
 * 航迹线（brand.md 第 6 节）：从视口左下方划向登录框左缘，1.5px，从透明渐亮到航迹青，末端一点白。
 * 首次出现时沿曲线描出（--motion-duration-trail），之后一小段亮光沿航迹循环飞行；终点节点由登录框负责。
 * 放在登录框容器里、贴在它左边：等比缩放并靠右上对齐，曲线终点 (1000, 0) 总落在框的左缘中线上，视口怎么变都对得上。
 * 不用 non-scaling-stroke：Chrome 里它会让 pathLength 归一化的虚线（描线动画）算错。
 */
export function Trail() {
  const id = "tr" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const d = "M0 560 C 260 560, 420 470, 560 330 S 820 20, 1000 0";
  return (
    <svg aria-hidden className="pointer-events-none absolute top-1/2 right-full h-[62vh] w-[100vw] overflow-visible" viewBox="0 0 1000 600" preserveAspectRatio="xMaxYMin meet">
      <defs>
        <linearGradient id={id + "g"} x1="0" y1="0" x2="1000" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="var(--brand-trail-color)" stopOpacity="0" />
          <stop offset="0.6" stopColor="var(--brand-trail-color)" stopOpacity="0.5" />
          <stop offset="0.92" stopColor="var(--brand-trail-color)" stopOpacity="1" />
          <stop offset="1" stopColor="var(--login-ribbon-edge)" stopOpacity="1" />
        </linearGradient>
        <filter id={id + "f"} x="-10%" y="-50%" width="120%" height="200%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>
      {/* 光晕：同一条曲线加粗、模糊 */}
      <path d={d} pathLength={1} fill="none" stroke={"url(#" + id + "g)"} strokeWidth="8" strokeOpacity="0.35" filter={"url(#" + id + "f)"} strokeDasharray="1" className="animate-trail-draw" />
      <path d={d} pathLength={1} fill="none" stroke={"url(#" + id + "g)"} strokeWidth="1.5" strokeLinecap="round" strokeDasharray="1" className="animate-trail-draw" />
      {/* 飞行的亮光：一段 0.1 长的虚线 */}
      <path d={d} pathLength={1} fill="none" stroke="var(--login-ribbon-edge)" strokeWidth="2" strokeLinecap="round" strokeDasharray="0.1 1" className="animate-trail-comet [animation-delay:var(--motion-duration-trail)] [animation-fill-mode:backwards]" />
    </svg>
  );
}
