import { clsx } from "clsx";
import { Badge } from "../../components/base/Badge";
import { useI18n } from "../../i18n/i18n-context";
import { isLive, phaseColor } from "./model";
import type { Phase } from "./source";
import { usePhaseLabel } from "./use-labels";

export { RuntimeChip } from "../../components/composite/runtime-ext";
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
