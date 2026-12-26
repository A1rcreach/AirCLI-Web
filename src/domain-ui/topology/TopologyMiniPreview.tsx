import { useMemo } from "react";
import { Network } from "lucide-react";
import { NavigationCue } from "../../components/base/NavigationCue";
import { Button } from "../../components/base/Button";
import { useI18n } from "../../i18n/i18n-context";
import { layoutTopology } from "./layout";
import { makeNodeId, traceLineage, type TopologyGraph, type TopologyTone } from "./model";

export interface TopologyMiniPreviewProps {
  graph: TopologyGraph;
  /** 当前宿主机节点 ID（例如 hub-1 或 local） */
  hostNodeId: string;
  loading?: boolean;
  onOpenFull: (focusNodeId: string) => void;
}

const TONE_COLOR_VAR: Record<TopologyTone, string> = {
  healthy: "var(--color-success)",
  expiring: "var(--color-warning)",
  warning: "var(--color-warning)",
  danger: "var(--color-danger)",
  neutral: "var(--color-text-tertiary)",
};

/**
 * 单机总览页内置的轻量缩略拓扑预览：
 * 复用同一套 TopologyGraph 与 layoutTopology 纯模型，零重复造轮子；
 * 点击直接深链跳转到发现模块的全局拓扑视图并聚焦当前宿主机节点。
 */
export function TopologyMiniPreview({
  graph,
  hostNodeId,
  loading = false,
  onOpenFull,
}: TopologyMiniPreviewProps) {
  const { t } = useI18n();

  const resolvedFocusId = useMemo(() => {
    const direct = makeNodeId("node", hostNodeId);
    if (graph.nodes.some((n) => n.id === direct)) return direct;
    return graph.resolvedHostNodeId ?? direct;
  }, [graph.nodes, graph.resolvedHostNodeId, hostNodeId]);

  const lineage = useMemo(
    () => traceLineage(graph, resolvedFocusId),
    [graph, resolvedFocusId],
  );

  const previewGraph = useMemo<TopologyGraph>(() => {
    if (!lineage || lineage.relatedNodeIds.size === 0) return graph;
    return {
      nodes: graph.nodes.filter((n) => lineage.relatedNodeIds.has(n.id)),
      edges: graph.edges.filter((e) => lineage.relatedEdgeIds.has(e.id)),
      gaps: graph.gaps,
      resolvedHostNodeId: graph.resolvedHostNodeId,
    };
  }, [graph, lineage]);

  const layout = useMemo(
    () =>
      layoutTopology(previewGraph, {
        nodeWidth: 168,
        nodeHeight: 34,
        columnGap: 72,
        rowGap: 12,
        paddingX: 20,
        paddingY: 12,
        headerHeight: 0,
      }),
    [previewGraph],
  );

  const counts = useMemo(() => {
    const related = lineage?.relatedNodeIds;
    const subset = related ? graph.nodes.filter((n) => related.has(n.id)) : graph.nodes;
    return {
      gw: subset.filter((n) => n.layer === "gateway").length,
      cert: subset.filter((n) => n.layer === "certificate").length,
      svc: subset.filter((n) => n.layer === "service").length,
    };
  }, [graph.nodes, lineage]);

  const hasGraph = graph.nodes.length > 0;

  return (
    <section
      data-cockpit-stage
      data-surface="topology"
      aria-label={t("topology.mini.title")}
      className="surface-hero material-rim relative mb-6 overflow-hidden rounded-xl border-transparent p-4"
    >
      <div aria-hidden className="horizon-glow" />
      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex size-7 items-center justify-center rounded-lg bg-accent-soft/65 text-accent-fg">
            <Network aria-hidden className="size-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-fg">{t("topology.mini.title")}</h2>
            <p className="text-2xs text-fg-tertiary">
              {hasGraph
                ? t("topology.mini.summary", counts)
                : t("topology.mini.subtitle")}
            </p>
          </div>
        </div>

        <Button
          size="sm"
          variant="ghost"
          icon={<NavigationCue kind="drill" />}
          onClick={() => onOpenFull(resolvedFocusId)}
        >
          {t("topology.mini.open")}
        </Button>
      </div>

      {loading && !hasGraph ? (
        <div className="mt-3 flex h-32 items-center justify-center text-xs text-fg-tertiary">
          {t("common.loading")}
        </div>
      ) : !hasGraph ? (
        <div className="mt-3 flex h-24 items-center justify-center text-xs text-fg-tertiary">
          {t("topology.mini.empty")}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => onOpenFull(resolvedFocusId)}
          aria-label={t("topology.mini.open")}
          className="group mt-3 block w-full cursor-pointer rounded-lg text-left transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-focus-ring"
        >
          <svg
            viewBox={`0 0 ${layout.bounds.width} ${layout.bounds.height}`}
            className="block h-40 w-full"
            preserveAspectRatio="xMidYMid meet"
            aria-hidden
          >
            {layout.edges.map(({ edge, path }) => {
              const related = !lineage || lineage.relatedEdgeIds.has(edge.id);
              return (
                <path
                  key={edge.id}
                  d={path}
                  fill="none"
                  stroke={TONE_COLOR_VAR[edge.tone]}
                  strokeWidth={related ? 2 : 1.2}
                  strokeOpacity={related ? 0.85 : 0.16}
                  strokeDasharray={
                    edge.tone === "danger"
                      ? "3 4"
                      : edge.tone === "warning" || edge.tone === "expiring" || edge.directNoTls
                        ? "5 3"
                        : undefined
                  }
                />
              );
            })}
            {layout.nodes.map((pn) => {
              const isFocus = pn.node.id === resolvedFocusId;
              const related = !lineage || lineage.relatedNodeIds.has(pn.node.id);
              const toneColor = TONE_COLOR_VAR[pn.node.tone];
              return (
                <g
                  key={pn.node.id}
                  transform={`translate(${pn.x} ${pn.y})`}
                  opacity={related ? 1 : 0.22}
                >
                  <rect
                    x={0}
                    y={0}
                    width={pn.width}
                    height={pn.height}
                    rx={7}
                    fill="var(--color-bg-surface)"
                    fillOpacity={isFocus ? 0.98 : 0.88}
                    stroke={isFocus ? "var(--color-accent-text)" : "var(--color-border-default)"}
                    strokeWidth={isFocus ? 1.5 : 0.9}
                  />
                  <rect x={1} y={6} width={2.5} height={pn.height - 12} rx={1.25} fill={toneColor} />
                  <text
                    x={11}
                    y={19}
                    fill="var(--color-text-primary)"
                    fontSize="10.5"
                    fontWeight={isFocus ? "600" : "500"}
                  >
                    {pn.node.label.length > 18 ? pn.node.label.slice(0, 17) + "…" : pn.node.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </button>
      )}
    </section>
  );
}
