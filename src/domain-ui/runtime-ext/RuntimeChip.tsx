import { clsx } from "clsx";
import { Cog, Container, type LucideIcon } from "lucide-react";

const RUNTIME_ICON: Record<string, LucideIcon> = { systemd: Cog, docker: Container };

/** 运行时标签：名字原样显示；docker 用信息色描边和 systemd 区分。 */
export function RuntimeChip({ runtime }: { runtime: string }) {
  const Icon = RUNTIME_ICON[runtime];
  return (
    <span className={clsx("inline-flex h-5 items-center gap-1 rounded-full border bg-inset px-2 font-mono text-2xs tracking-tight", runtime === "docker" ? "border-state-info/40 text-state-info" : "border-line-subtle text-fg-secondary")}>
      {Icon ? <Icon aria-hidden className="size-3" /> : null}
      {runtime}
    </span>
  );
}
