import { Badge } from "../../components/base/Badge";
import { useI18n } from "../../i18n/i18n-context";
import { asNodeStatus, jobPhaseTone, nodeStatusTone, targetPhaseTone } from "./model";

/** 节点在线状态徽标；online 带 live 圆点。 */
export function NodeStatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  const s = asNodeStatus(status);
  const key = ("nodes.status." + s) as "nodes.status.online";
  return (
    <Badge tone={nodeStatusTone(s)} dot live={s === "online"}>
      {t(key)}
    </Badge>
  );
}

export function JobPhaseBadge({ phase }: { phase: string }) {
  const { t } = useI18n();
  const key = ("nodes.job." + phase) as "nodes.job.pending";
  const label = t(key);
  return (
    <Badge tone={jobPhaseTone(phase)} dot>
      {label === key ? phase : label}
    </Badge>
  );
}

export function TargetPhaseBadge({ phase }: { phase: string }) {
  const { t } = useI18n();
  const key = ("nodes.target." + phase) as "nodes.target.pending";
  const label = t(key);
  return (
    <Badge tone={targetPhaseTone(phase)} dot>
      {label === key ? phase : label}
    </Badge>
  );
}

export function staleHint(status: string, inventoryStale: boolean): boolean {
  return inventoryStale || asNodeStatus(status) === "offline";
}
