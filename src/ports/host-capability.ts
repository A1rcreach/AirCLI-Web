import { useMemo } from "react";
import { useAvailability } from "../access";
import { queryKeys, useDomainQuery } from "../api";
import { useI18n } from "../i18n/i18n-context";
import {
  evaluateHostCapability,
  resolveHostDirectory,
  resolveTargetHostEntry,
  snapshotFromHostRecord,
  useNodeScope,
  type HostCapabilityVerdict,
} from "../node-scope";
import { LOCAL_HOST_ID } from "../primitive/local-host";
import { useSources } from "./sources-context";

export interface ResolvedHostCapability extends HostCapabilityVerdict {
  /** 明确不可用时的已翻译原因文案（直接传入 ActionButton.blocked 或 Button.unavailableReason）；非 blocked 时为 undefined */
  readonly reason: string | undefined;
  /** 快照过期或未上报时的已翻译温和提示（不禁用按钮）；非 stale 时为 undefined */
  readonly hint: string | undefined;
}

export interface TargetHostCapabilityOptions {
  /** 显式指定目标节点 id（例如跨节点恢复详情页）；缺省跟随当前 useNodeScope().nodeId */
  readonly targetNodeId?: string | null;
}

/**
 * 读取当前目标机的服务端 host_capabilities 观测并给出操作预判（全站唯一响应式入口）。
 * - 复用 queryKeys.hub.fleet.list 缓存，不发额外重复请求；
 * - 订阅 useNodeScope().nodeId，多节点切换后立即可对称切换到新目标机的观测，不残留上一节点状态；
 * - 无 node.list 权限或目录尚未返回时不阻塞也不弹噪音。
 */
export function useTargetHostCapability(
  kind: string | null | undefined,
  options?: TargetHostCapabilityOptions,
): ResolvedHostCapability {
  const { t, tOr } = useI18n();
  const { fleet: nodesSource } = useSources();
  const nodeListAccess = useAvailability("node.list");
  const { nodeId: scopeNodeId } = useNodeScope();

  const effectiveNodeId = options && "targetNodeId" in options ? (options.targetNodeId ?? null) : scopeNodeId;
  const canListNodes = nodeListAccess.state === "available";
  const enabled = Boolean(kind?.trim()) && canListNodes;

  const nodesQuery = useDomainQuery(queryKeys.hub.fleet.list, (signal) => nodesSource.list(signal), {
    enabled,
    staleTime: 30_000,
  });

  const verdict = useMemo(() => {
    if (!enabled || !nodesQuery.data) {
      return evaluateHostCapability(null, kind);
    }
    const directory = resolveHostDirectory({
      hubMode: undefined,
      hubNodeId: undefined,
      nodes: nodesQuery.data,
      localHostId: LOCAL_HOST_ID,
    });
    const entry = resolveTargetHostEntry(directory, effectiveNodeId);
    return evaluateHostCapability(snapshotFromHostRecord(entry?.record), kind);
  }, [enabled, nodesQuery.data, effectiveNodeId, kind]);

  const translated = useMemo(() => {
    if (!verdict.reasonKey || !verdict.reasonParams) return undefined;
    const runtimeLabel = tOr("runtimes.kind." + verdict.reasonParams.runtime, verdict.reasonParams.runtime);
    return t(verdict.reasonKey, { runtime: runtimeLabel });
  }, [verdict.reasonKey, verdict.reasonParams, t, tOr]);

  return {
    ...verdict,
    reason: verdict.blocked ? translated : undefined,
    hint: verdict.stale ? translated : undefined,
  };
}
