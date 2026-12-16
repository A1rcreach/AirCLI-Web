import { useAvailability } from "./access-context";
import type { OpName } from "./model";

/**
 * 管理员专属的高危入口（容器终端、删卷、引擎配置、改 compose 文件、恢复备份）是否出现：策略不允许时整个不出现，
 * 不给非管理员看一个永远点不了的入口；未连接、只读模式照常出现（入口自己写原因）；权限待定时先不出现。
 * 是否允许只看服务端对这个 op 的裁决，不在前端判断角色。
 */
export function useAdminVisible(op: OpName, resource?: string): boolean {
  const a = useAvailability(op, resource);
  return !(a.state === "pending" || (a.state === "unavailable" && a.cause.kind === "policy"));
}
