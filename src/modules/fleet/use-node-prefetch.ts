import { useQueryClient } from "@tanstack/react-query";
import { queryKeys, useActionMutation, useDomainQuery } from "../../api";
import { useSources } from "../../app/sources-context";
import { useI18n } from "../../i18n/i18n-context";
import { useNavigation } from "../../routing";
import { LOCAL_HOST_ID } from "../../primitive/local-host";
import type { NodeDetail, NodeRecord } from "./source";

/** 悬停预取节点详情（供 overview 等跨模块卡片消费，避免穿透 useSources().fleet）。 */
export function usePrefetchNodeDetail() {
  const queryClient = useQueryClient();
  const nodesSource = useSources().fleet;
  return (id: string) => {
    void queryClient.prefetchQuery({
      queryKey: queryKeys.hub.fleet.detail(id),
      queryFn: ({ signal }) => nodesSource.show(id, signal),
      staleTime: 15_000,
    });
  };
}

/** 单节点详情查询与治理操作（供 host-telemetry 驾驶舱消费，避免穿透 useSources().fleet）。 */
export function useNodeDetailGovernance(id: string) {
  const { t } = useI18n();
  const source = useSources().fleet;
  const { navigate } = useNavigation();
  const queryClient = useQueryClient();

  const detail = useDomainQuery<NodeDetail>(
    queryKeys.hub.fleet.detail(id),
    (signal) => source.show(id, signal),
    {
      placeholderData: (prev) => {
        if (prev) return prev;
        const cachedList = queryClient.getQueryData<readonly NodeRecord[]>(queryKeys.hub.fleet.list);
        if (!cachedList?.length) return undefined;
        const matched =
          cachedList.find((item) => item.id === id) ??
          (id === LOCAL_HOST_ID && cachedList.length === 1 ? cachedList[0] : undefined);
        return matched ? { node: matched, inventoryJson: "" } : undefined;
      },
    },
  );

  const resolvedNodeId = detail.status === "success" ? detail.data.node.id : id;

  const leaveNode = useActionMutation({
    mutationFn: () => source.leave(resolvedNodeId),
    success: () => t("nodes.danger.left"),
    invalidate: [queryKeys.hub.fleet.all],
    onSuccess: () => void navigate({ to: "/overview" }),
  });

  const revokeNode = useActionMutation({
    mutationFn: () => source.revoke(resolvedNodeId),
    success: () => t("nodes.danger.revoked"),
    invalidate: [queryKeys.hub.fleet.all],
  });

  return { detail, resolvedNodeId, leaveNode, revokeNode };
}
