import lensMap from "./lens-map.png";
import type { StageRendererProps } from "../../types";

/** 曜光主题 SDF 圆角倒角透镜置换滤镜 ID：由 backdrop-filter: url(#…) 引用，仅 Chromium 生效。 */
export const LUMEN_LENS_FILTER_ID = "aircreach-lumen-lens";

/**
 * 曜光主题舞台：只挂载 SDF 圆角倒角透镜置换滤镜定义（256×160 圆角矩形 SDF 倒角置换图：
 * 内部 ~83% 面积为精确中性灰 R=128/G=128 零畸变，仅外圈倒角产生平滑法向折射，scale=12 保持物理克制）。
 * 背景光场沿用暗色主题舞台；切离主题时随 AppShell 卸载。
 */
export function LumenStage({ materialTier }: StageRendererProps) {
  if (materialTier === 0) return null;
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="0"
      height="0"
      data-part="lumen-lens-svg"
    >
      <defs>
        <filter
          id={LUMEN_LENS_FILTER_ID}
          x="0%"
          y="0%"
          width="100%"
          height="100%"
          colorInterpolationFilters="sRGB"
        >
          <feImage
            href={lensMap}
            preserveAspectRatio="none"
            x="0"
            y="0"
            width="100%"
            height="100%"
            result="lensMap"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="lensMap"
            scale={12}
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}
