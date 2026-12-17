import { clsx } from "clsx";
import { Cog, Container, Ship, type LucideIcon } from "lucide-react";
import { Badge } from "../../components/base/Badge";
import { useI18n } from "../../i18n/i18n-context";
import { isLive, phaseColor } from "./model";
import type { Phase } from "./source";
import { usePhaseLabel } from "./use-labels";
/** 相位圆点：语义色 + 一圈同色光晕；运行中、启动中、停止中带缓慢扩散 */
export function PhaseOrb({ phase, size = "md" }: { phase: Phase; size?: "sm" | "md" | "lg" }) {
  const color = phaseColor(phase);
  const px = size === "lg" ? "size-3" : size === "md" ? "size-2.5" : "size-2";
  return (
    <span aria-hidden className={clsx("relative inline-flex shrink-0", px)}>
      {isLive(phase) ? <span className="absolute inset-0 animate-node-pulse rounded-full" style={{ background: color }} /> : null}
      <span className="relative size-full rounded-full" style={{ background: color, boxShadow: `0 0 0 3px color-mix(in srgb, ${color} 18%, transparent), 0 0 10px color-mix(in srgb, ${color} 60%, transparent)` }} />
    </span>
  );
}

/** 自动发现登记的服务：未接管时是“自动发现 · 仅观察”，接管后是“已接管” */
export function AutoBadge({ pinned }: { pinned: boolean }) {
  const { t } = useI18n();
  return pinned ? <Badge tone="accent">{t("services.pinned")}</Badge> : <Badge tone="info">{t("services.auto") + " · " + t("services.auto.observed")}</Badge>;
}

/** 相位文字（带圆点）：颜色只是辅助，文字总在 */
export function PhaseText({ phase, className }: { phase: Phase; className?: string }) {
  const label = usePhaseLabel();
  return (
    <span className={clsx("inline-flex items-center gap-2 whitespace-nowrap", className)}>
      <PhaseOrb phase={phase} size="sm" />
      <span style={{ color: phase === "stopped" || phase === "absent" || phase === "unknown" ? undefined : phaseColor(phase) }}>{label(phase)}</span>
    </span>
  );
}

const RUNTIME_ICON: Record<string, LucideIcon> = { systemd: Cog, docker: Container, kube: Ship };

/** 运行时标签：名字原样显示；认识的运行时带图标，docker 用信息色、kube 用强调色描边和 systemd 区分 */
export function RuntimeChip({ runtime }: { runtime: string }) {
  const Icon = RUNTIME_ICON[runtime];
  return (
    <span className={clsx("inline-flex h-5 items-center gap-1 rounded-full border bg-inset px-2 font-mono text-2xs tracking-tight", runtime === "docker" ? "border-state-info/40 text-state-info" : runtime === "kube" ? "border-accent/40 text-accent-fg" : "border-line-subtle text-fg-secondary")}>
      {Icon ? <Icon aria-hidden className="size-3" /> : null}
      {runtime}
    </span>
  );
}
