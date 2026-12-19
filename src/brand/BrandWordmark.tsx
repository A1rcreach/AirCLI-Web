import { clsx } from "clsx";

export interface BrandWordmarkProps {
  /** 字标高度（像素），宽度按几何比例自动计算 */
  size?: number;
  className?: string;
  /** 给读屏的名字；装饰用途时不传 */
  label?: string;
}

/**
 * AirCreach 定制几何字标（Λ I R C R ≡ Λ C H）：
 * 无横梁锐角 Λ、全高竖笔 I、三横无竖笔 ≡；纯描边矢量，颜色继承 currentColor，零硬编码色值，三套主题下同样锐利。
 */
export function BrandWordmark({ size = 20, className, label }: BrandWordmarkProps) {
  const width = Math.round((size * 415) / 30);
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-brand-wordmark=""
      className={clsx("inline-flex shrink-0 items-center leading-none text-fg", className)}
    >
      <svg
        width={width}
        height={size}
        viewBox="-1 1.5 417 30"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="overflow-visible"
      >
        <g stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          {/* Λ */}
          <path d="M 2 27 L 14.5 3 L 27 27" />
          {/* I */}
          <path d="M 55 3 L 55 27" />
          {/* R */}
          <path d="M 83 27 L 83 3 L 99 3 C 107 3, 108 14, 99 15 L 83 15 M 95 15 L 108 27" />
          {/* C */}
          <path d="M 159 6.5 C 152.5 2, 140.5 2, 135 8 C 130.5 13, 130.5 17, 135 22 C 140.5 28, 152.5 28, 159 23.5" />
          {/* R */}
          <path d="M 188 27 L 188 3 L 204 3 C 212 3, 213 14, 204 15 L 188 15 M 200 15 L 213 27" />
          {/* ≡（三横无竖笔） */}
          <path d="M 241 3 L 262 3 M 241 15 L 258 15 M 241 27 L 262 27" />
          {/* Λ */}
          <path d="M 289 27 L 301.5 3 L 314 27" />
          {/* C */}
          <path d="M 364 6.5 C 357.5 2, 345.5 2, 340 8 C 335.5 13, 335.5 17, 340 22 C 345.5 28, 357.5 28, 364 23.5" />
          {/* H */}
          <path d="M 390 3 L 390 27 M 413 3 L 413 27 M 390 15 L 413 15" />
        </g>
      </svg>
    </span>
  );
}
