import { useId } from "react";

/**
 * 零依赖电影级胶片颗粒与镜头暗角调色层（Film Grain + Optical Vignette）：
 * - 内联 SVG <feTurbulence type="fractalNoise"> 极细无色银盐微噪点，消除高饱和玻璃界面的数码塑料感；
 * - 边缘柔光径向暗角（vignette）按暗色 / 浅色 / 液态玻璃三套主题独立调参（见 tokens.css --ac-grain-* / --ac-vignette-*）；
 * - 严格 pointer-events: none 且在 Tier 0 降级与 prefers-reduced-transparency 下自动隐藏，零交互干扰、零性能损耗。
 */
export function FilmGradeOverlay() {
  const uid = "acgrain" + useId().replace(/[^a-zA-Z0-9]/g, "");

  return (
    <div aria-hidden="true" data-part="film-grade" className="ac-film-grade">
      <svg className="ac-film-grain" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <filter id={uid}>
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.78"
            numOctaves={3}
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#${uid})`} />
      </svg>
      <div className="ac-film-vignette" />
    </div>
  );
}
