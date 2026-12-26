import { clsx } from "clsx";
import { Badge } from "../../components/base/Badge";
import { LifecycleGlyph, type LifecycleState } from "../../components/base/LifecycleGlyph";
import { useI18n } from "../../i18n/i18n-context";
import { phaseColor } from "./model";
import type { Phase } from "./source";
import { usePhaseLabel } from "./use-labels";

export { RuntimeChip } from "../../domain-ui/runtime-ext";

const PHASE_TO_LIFECYCLE: Record<Phase, LifecycleState> = {
  running: "running",
  starting: "starting",
  stopping: "draining",
  degraded: "degraded",
  paused: "draining",
  failed: "failed",
  stopped: "stopped",
  absent: "stopped",
  unknown: "unknown",
};

/** 服务生命周期精密几何字形（委托 L2 LifecycleGlyph，彻底区分于主机连通性圆点） */
export function PhaseOrb({ phase, size = "md" }: { phase: Phase; size?: "sm" | "md" | "lg" }) {
  return <LifecycleGlyph state={PHASE_TO_LIFECYCLE[phase]} size={size} />;
}

/** 自动发现登记的服务：未接管时是“自动发现 · 仅观察”，接管后是“已接管” */
export function AutoBadge({ pinned }: { pinned: boolean }) {
  const { t } = useI18n();
  return pinned ? <Badge tone="accent">{t("services.pinned")}</Badge> : <Badge tone="info">{t("services.auto") + " · " + t("services.auto.observed")}</Badge>;
}

/** 相位文字（带几何生命周期字形）：颜色只是辅助，形状与文字双重编码 */
export function PhaseText({ phase, className }: { phase: Phase; className?: string }) {
  const label = usePhaseLabel();
  return (
    <span className={clsx("inline-flex items-center gap-2 whitespace-nowrap", className)}>
      <PhaseOrb phase={phase} size="sm" />
      <span style={{ color: phase === "stopped" || phase === "absent" || phase === "unknown" ? undefined : phaseColor(phase) }}>{label(phase)}</span>
    </span>
  );
}
