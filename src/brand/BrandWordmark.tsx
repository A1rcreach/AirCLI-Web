import { clsx } from "clsx";

export interface BrandWordmarkProps {
  /** 字标高度（像素），宽度按几何比例自动计算 */
  size?: number;
  className?: string;
  /** 给读屏的名字；装饰用途时不传 */
  label?: string;
}

/**
 * AirCreach 几何字标（AIRCREACH）：
 * 纯矢量手工重绘宽字距无衬线大写，修正视觉板中 E 的字形细节；颜色继承 currentColor 或主题前景，零硬编码色值。
 */
export function BrandWordmark({ size = 20, className, label }: BrandWordmarkProps) {
  const width = Math.round(size * 8.52);
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-brand-wordmark=""
      className={clsx("inline-flex items-center leading-none text-fg", className)}
    >
      <svg
        width={width}
        height={size}
        viewBox="0 0 426 50"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <g stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          {/* A */}
          <path d="M8 40 L22 10 L36 40" />
          <path d="M14 29 L30 29" strokeOpacity="0.85" />
          {/* I */}
          <path d="M62 10 L62 40" />
          {/* R */}
          <path d="M88 40 L88 10 L106 10 C113 10 117 14 117 19.5 C117 25 113 28.5 106 28.5 L88 28.5" />
          <path d="M104 28.5 L118 40" />
          {/* C */}
          <path d="M167 15 C163 11.5 158 10 152 10 C142.5 10 136 16.5 136 25 C136 33.5 142.5 40 152 40 C158 40 163 38.5 167 35" />
          {/* R */}
          <path d="M190 40 L190 10 L208 10 C215 10 219 14 219 19.5 C219 25 215 28.5 208 28.5 L190 28.5" />
          <path d="M206 28.5 L220 40" />
          {/* E（干净水平三横） */}
          <path d="M266 10 L243 10 L243 40 L266 40" />
          <path d="M243 25 L262 25" />
          {/* A */}
          <path d="M286 40 L300 10 L314 40" />
          <path d="M292 29 L308 29" strokeOpacity="0.85" />
          {/* C */}
          <path d="M361 15 C357 11.5 352 10 346 10 C336.5 10 330 16.5 330 25 C330 33.5 336.5 40 346 40 C352 40 357 38.5 361 35" />
          {/* H（完整双竖 + 水平横梁） */}
          <path d="M380 10 L380 40" />
          <path d="M380 25 L404 25" />
          <path d="M404 10 L404 40" />
        </g>
        {/* 尾端微小四角星点睛 */}
        <path
          d="M418 10 L419.4 13.6 L423 15 L419.4 16.4 L418 20 L416.6 16.4 L413 15 L416.6 13.6 Z"
          fill="var(--brand-highlight)"
        />
      </svg>
    </span>
  );
}
