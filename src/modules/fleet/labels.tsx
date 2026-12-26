import { Badge } from "../../components/base/Badge";
import { HostPresenceIndicator, type HostPresenceState } from "../../components/base/HostPresenceIndicator";
import { useI18n } from "../../i18n/i18n-context";
import { asNodeStatus, type NodeStatus, nodeStatusTone } from "./model";

const NODE_STATUS_PRESENCE: Record<NodeStatus, HostPresenceState> = {
  online: "online",
  joining: "joining",
  offline: "offline",
  revoked: "critical",
};

/** 节点在线状态徽标；前置 HostPresenceIndicator 信号脉搏指示。 */
export function NodeStatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  const s = asNodeStatus(status);
  const key = ("nodes.status." + s) as "nodes.status.online";
  return (
    <Badge tone={nodeStatusTone(s)} leading={<HostPresenceIndicator state={NODE_STATUS_PRESENCE[s]} size="sm" />}>
      {t(key)}
    </Badge>
  );
}
