import { Badge, type BadgeTone } from "../../components/base/Badge";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { phaseOf, type Phase } from "./model";

const PHASE_TONE: Record<Phase, BadgeTone> = { running: "success", starting: "info", backoff: "warning", stopped: "neutral" };
const PHASE_KEY: Record<Phase, MessageKey> = { running: "sites.phase.running", starting: "sites.phase.starting", backoff: "sites.phase.backoff", stopped: "sites.phase.stopped" };

/** 网关进程相位：颜色 + 文字；认不出的相位原样显示 */
export function PhaseBadge({ phase }: { phase: string }) {
  const { t } = useI18n();
  const known = phaseOf(phase);
  return (
    <Badge tone={known ? PHASE_TONE[known] : "neutral"} dot live={known === "running"}>
      {known ? t(PHASE_KEY[known]) : phase}
    </Badge>
  );
}
