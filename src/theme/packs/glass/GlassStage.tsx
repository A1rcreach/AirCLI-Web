import type { StageRendererProps } from "../../types";
import { LIQUID_REFRACT_FILTER_ID } from "./refraction";

/**
 * 旗舰玻璃主题（Liquid Glass 2.0）专属动态光场舞台：
 * - 纯净明亮的多光源日光 / 天青 / 薄荷晨光画布，响应 --stage-parallax-back 微视差；
 * - 极细腻光学微距颗粒（Tier 1/2 启用，Tier 0 实面降级时关闭）；
 * - 仅在 Tier 2（Chromium 运行时能力探测通过）挂载全局共享的轻量 SVG 液体折射滤镜；
 * - 切离 glass 主题时由 AppShell 立即卸载，零常驻 GPU 消耗。
 */
export function GlassStage({ manifest, materialTier }: StageRendererProps) {
  const showGrain = manifest.stagePreset.grain && materialTier > 0;

  return (
    <div
      data-part="glass-stage"
      data-material-tier={String(materialTier)}
      className="ac-glass-stage"
    >
      {materialTier === 2 ? (
        <svg
          aria-hidden="true"
          focusable="false"
          width="0"
          height="0"
          className="ac-glass-refract-defs"
          data-part="glass-refract-svg"
        >
          <defs>
            <filter
              id={LIQUID_REFRACT_FILTER_ID}
              x="-8%"
              y="-8%"
              width="116%"
              height="116%"
              colorInterpolationFilters="sRGB"
            >
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.012 0.018"
                numOctaves={2}
                seed={7}
                result="noise"
              />
              <feGaussianBlur in="noise" stdDeviation="2.5" result="softNoise" />
              <feDisplacementMap
                in="SourceGraphic"
                in2="softNoise"
                scale={4}
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </defs>
        </svg>
      ) : null}

      <div data-part="glass-stage-field" className="ac-glass-stage-field">
        <span className="ac-glass-orb ac-glass-orb-sky" />
        <span className="ac-glass-orb ac-glass-orb-mint" />
        <span className="ac-glass-orb ac-glass-orb-sun" />
        <span className="ac-glass-orb ac-glass-orb-glacier" />
      </div>

      {showGrain ? <div data-part="glass-stage-grain" className="ac-glass-stage-grain" /> : null}
    </div>
  );
}
