import { clsx } from "clsx";
import { MapPin } from "lucide-react";
import flagsSpriteUrl from "../../assets/flags.svg";
import { hasRegionFlag } from "../../node-scope/host-meta";

export type RegionFlagSize = "xs" | "sm";

export interface RegionFlagProps {
  /** ISO 3166-1 alpha-2 国家/地区码（如 "JP"、"SG"） */
  readonly code?: string;
  readonly size?: RegionFlagSize;
  readonly className?: string;
}

const SIZE_CLASS: Readonly<Record<RegionFlagSize, string>> = {
  xs: "h-[10.5px] w-3.5",
  sm: "h-3 w-4",
};

/**
 * 离线彩色国旗原语（全平台一致，绕开 Windows Emoji 缺失）：
 * - 通过 Vite 同源静态资源引用单文件 SVG Sprite（src/assets/flags.svg），1 次请求、零外网依赖、零 JS 体积膨胀；
 * - 顶层 after:ring-1 after:ring-inset after:ring-fg/10 防止白/黑边旗帜在五套主题下融进背景；
 * - 未收录的地区码优雅回退为单色 MapPin 微图标。
 */
export function RegionFlag({ code, size = "xs", className }: RegionFlagProps) {
  const cc = code?.trim().toUpperCase() ?? "";
  if (!hasRegionFlag(cc)) {
    return <MapPin aria-hidden strokeWidth={1.75} className={clsx("size-3 shrink-0 text-fg-tertiary", className)} />;
  }

  return (
    <span
      aria-hidden
      data-region-flag={cc}
      className={clsx(
        "relative inline-flex shrink-0 overflow-hidden rounded-[2px] align-middle",
        "after:pointer-events-none after:absolute after:inset-0 after:rounded-[2px] after:ring-1 after:ring-inset after:ring-fg/10",
        SIZE_CLASS[size],
        className,
      )}
    >
      <svg viewBox="0 0 640 480" focusable="false" className="size-full">
        <use href={`${flagsSpriteUrl}#flag-${cc}`} />
      </svg>
    </span>
  );
}
