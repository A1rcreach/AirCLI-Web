import { useMemo } from "react";
import { Network } from "lucide-react";
import { useI18n } from "../../../i18n/i18n-context";
import { TopologyCanvas } from "./TopologyCanvas";
import { TopologyDetailDrawer } from "./TopologyDetailDrawer";
import type { TopologyGraph } from "./model";

export interface TopologyWorkspaceProps {
  graph: TopologyGraph;
  loading?: boolean;
  hasAnySource?: boolean;
  focusedId: string | null;
  onFocusChange: (nodeId: string | null) => void;
}

/**
 * 发现模块内置的全局四层空间拓扑工作区：
 * 组合无边框光场融合画布、空态/权限降级与纯浮层节点详情 Drawer。
 */
export function TopologyWorkspace({
  graph,
  loading = false,
  hasAnySource = true,
  focusedId,
  onFocusChange,
}: TopologyWorkspaceProps) {
  const { t } = useI18n();

  const focusedNode = useMemo(
    () => (focusedId ? graph.nodes.find((n) => n.id === focusedId) ?? null : null),
    [focusedId, graph.nodes],
  );

  if (!hasAnySource) {
    return (
      <div className="flex h-[360px] flex-col items-center justify-center gap-2 text-center">
        <span className="inline-flex size-10 items-center justify-center rounded-xl bg-inset/70 text-fg-tertiary">
          <Network aria-hidden className="size-5" />
        </span>
        <p className="text-sm font-medium text-fg">{t("topology.empty.title")}</p>
        <p className="max-w-md text-xs text-fg-tertiary">{t("topology.empty.noAccess")}</p>
      </div>
    );
  }

  if (loading && graph.nodes.length === 0) {
    return (
      <div className="flex h-[420px] items-center justify-center text-sm text-fg-tertiary">
        {t("common.loading")}
      </div>
    );
  }

  if (graph.nodes.length === 0) {
    return (
      <div className="flex h-[360px] flex-col items-center justify-center gap-2 text-center">
        <span className="inline-flex size-10 items-center justify-center rounded-xl bg-inset/70 text-fg-tertiary">
          <Network aria-hidden className="size-5" />
        </span>
        <p className="text-sm font-medium text-fg">{t("topology.empty.title")}</p>
        <p className="max-w-md text-xs text-fg-tertiary">{t("topology.empty.desc")}</p>
      </div>
    );
  }

  return (
    <>
      <TopologyCanvas
        graph={graph}
        focusedId={focusedNode?.id ?? null}
        onFocusChange={onFocusChange}
      />
      <TopologyDetailDrawer
        graph={graph}
        node={focusedNode}
        onClose={() => onFocusChange(null)}
        onSelectNode={(id) => onFocusChange(id)}
      />
    </>
  );
}
