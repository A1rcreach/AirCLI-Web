import { clsx } from "clsx";

/** 骨架屏：占位形状与真实内容一致；减少动效时停止流光，只留静态底色。 */
export function Skeleton({ className, label }: { className?: string; label?: string }) {
  return (
    <div
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={clsx(
        "rounded-md bg-pressed bg-[linear-gradient(90deg,transparent_0%,var(--color-bg-hover)_40%,var(--color-border-default)_50%,var(--color-bg-hover)_60%,transparent_100%)] bg-[length:200%_100%] animate-shimmer",
        className,
      )}
    />
  );
}
