import { Badge } from "../../components/base/Badge";
import { useI18n } from "../../i18n/i18n-context";
import { StatusIndicator, type StatusState } from "../../components/base/StatusIndicator";
import { asNodeStatus, type NodeStatus, nodeStatusTone } from "./model";

const NODE_STATUS_STATE: Record<NodeStatus, StatusState> = {
  online: "online",
  joining: "joining",
  offline: "offline",
  revoked: "critical",
};

/** 节点在线状态徽标；前置 StatusIndicator 六态语义指示（详情页页头）。 */
export function NodeStatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  const s = asNodeStatus(status);
  const key = ("nodes.status." + s) as "nodes.status.online";
  return (
    <Badge tone={nodeStatusTone(s)} leading={<StatusIndicator state={NODE_STATUS_STATE[s]} size="header" className="-ml-1" />}>
      {t(key)}
    </Badge>
  );
}
