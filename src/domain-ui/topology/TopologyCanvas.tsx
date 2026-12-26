import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { clsx } from "clsx";
import { Maximize2, Minus, Plus, RotateCcw, X } from "lucide-react";
import { Button } from "../../components/base/Button";
import { useI18n } from "../../i18n/i18n-context";
import { tKey } from "../../i18n/locale";
import { layoutTopology } from "./layout";
import {
  traceLineage,
  type TopologyGraph,
  type TopologyLayer,
  type TopologyNode,
  type TopologyTone,
} from "./model";

export interface TopologyCanvasProps {
  graph: TopologyGraph;
  focusedId: string | null;
  onFocusChange: (nodeId: string | null) => void;
  className?: string;
}

const MIN_ZOOM = 0.45;
const MAX_ZOOM = 2.2;
const ZOOM_STEP = 1.18;

const TONE_COLOR_VAR: Record<TopologyTone, string> = {
  healthy: "var(--color-success)",
  expiring: "var(--color-warning)",
  warning: "var(--color-warning)",
  danger: "var(--color-danger)",
  neutral: "var(--color-text-tertiary)",
};

const LEGEND_TONES: readonly TopologyTone[] = ["healthy", "expiring", "warning", "danger"];

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function truncateText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return text.slice(0, Math.max(1, maxChars - 1)) + "…";
}

function layerShortMark(layer: TopologyLayer): string {
  switch (layer) {
    case "gateway":
      return "GW";
    case "certificate":
      return "TLS";
    case "service":
      return "SVC";
    case "node":
      return "HOST";
  }
}

export function TopologyCanvas({
  graph,
  focusedId,
  onFocusChange,
  className,
}: TopologyCanvasProps) {
  const { t } = useI18n();
  const markerPrefix = useId().replace(/:/g, "");
  const containerRef = useRef<HTMLDivElement>(null);
  const layout = useMemo(() => layoutTopology(graph), [graph]);
  const lineage = useMemo(
    () => (focusedId ? traceLineage(graph, focusedId) : null),
    [graph, focusedId],
  );

  const [viewport, setViewport] = useState({ x: 0, y: 0, scale: 1 });
  const [dragging, setDragging] = useState(false);
  const dragOrigin = useRef<{ pointerId: number; x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  const userInteractedRef = useRef(false);

  const computeFitViewport = useCallback(() => {
    const el = containerRef.current;
    const cw = el?.clientWidth || 1040;
    const ch = el?.clientHeight || 540;
    const bw = Math.max(1, layout.bounds.width);
    const bh = Math.max(1, layout.bounds.height);
    const scale = clamp(Math.min((cw - 32) / bw, (ch - 32) / bh, 1.08), MIN_ZOOM, 1.2);
    const x = (cw - bw * scale) / 2;
    const y = (ch - bh * scale) / 2;
    return { x, y, scale };
  }, [layout.bounds.height, layout.bounds.width]);

  const fit = useCallback(() => {
    userInteractedRef.current = false;
    setViewport(computeFitViewport());
  }, [computeFitViewport]);

  const reset = useCallback(() => {
    userInteractedRef.current = true;
    const el = containerRef.current;
    const cw = el?.clientWidth || 1040;
    const ch = el?.clientHeight || 540;
    const x = Math.max(16, (cw - layout.bounds.width) / 2);
    const y = Math.max(12, (ch - layout.bounds.height) / 2);
    setViewport({ x, y, scale: 1 });
  }, [layout.bounds.height, layout.bounds.width]);

  useEffect(() => {
    if (graph.nodes.length === 0 || userInteractedRef.current) return;
    const next = computeFitViewport();
    setViewport((prev) =>
      Math.abs(prev.x - next.x) < 0.5 &&
      Math.abs(prev.y - next.y) < 0.5 &&
      Math.abs(prev.scale - next.scale) < 0.001
        ? prev
        : next,
    );
  }, [computeFitViewport, graph.nodes.length]);

  const zoomAt = useCallback((factor: number, anchorX?: number, anchorY?: number) => {
    userInteractedRef.current = true;
    setViewport((prev) => {
      const el = containerRef.current;
      const cx = anchorX ?? (el?.clientWidth || 1040) / 2;
      const cy = anchorY ?? (el?.clientHeight || 540) / 2;
      const nextScale = clamp(prev.scale * factor, MIN_ZOOM, MAX_ZOOM);
      const ratio = nextScale / prev.scale;
      return {
        scale: nextScale,
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
      };
    });
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: globalThis.WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
      zoomAt(factor, e.clientX - rect.left, e.clientY - rect.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const handlePointerDown = useCallback((e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const target = e.target as Element | null;
    if (target?.closest("[data-topology-node]")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragOrigin.current = {
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      vx: viewport.x,
      vy: viewport.y,
      moved: false,
    };
    setDragging(true);
  }, [viewport.x, viewport.y]);

  const handlePointerMove = useCallback((e: PointerEvent<SVGSVGElement>) => {
    const origin = dragOrigin.current;
    if (!origin || origin.pointerId !== e.pointerId) return;
    const dx = e.clientX - origin.x;
    const dy = e.clientY - origin.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      origin.moved = true;
      userInteractedRef.current = true;
    }
    setViewport((prev) => ({ ...prev, x: origin.vx + dx, y: origin.vy + dy }));
  }, []);

  const handlePointerUp = useCallback(
    (e: PointerEvent<SVGSVGElement>) => {
      const origin = dragOrigin.current;
      if (!origin || origin.pointerId !== e.pointerId) return;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      const wasClick = !origin.moved;
      dragOrigin.current = null;
      setDragging(false);
      if (wasClick && focusedId) {
        onFocusChange(null);
      }
    },
    [focusedId, onFocusChange],
  );

  const handleContainerKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "Escape" && focusedId) {
        e.preventDefault();
        onFocusChange(null);
      }
    },
    [focusedId, onFocusChange],
  );

  const handleNodeKeyDown = useCallback(
    (e: KeyboardEvent<SVGGElement>, node: TopologyNode) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        onFocusChange(focusedId === node.id ? null : node.id);
      } else if (e.key === "Escape" && focusedId) {
        e.preventDefault();
        e.stopPropagation();
        onFocusChange(null);
      }
    },
    [focusedId, onFocusChange],
  );

  const zoomPct = Math.round(viewport.scale * 100);

  return (
    <div
      data-surface="topology"
      onKeyDown={handleContainerKeyDown}
      className={clsx("relative flex flex-col gap-3", className)}
    >
      {/* 顶部极轻量悬浮控制与图例条（无缝融入光场，无重边框大盒子） */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-3 text-2xs text-fg-secondary">
          <span className="material-rim-subtle inline-flex items-center rounded-full bg-surface/80 px-2.5 py-1 font-mono text-fg-secondary backdrop-blur-md">
            {t("topology.stat.nodes", { n: graph.nodes.length })} · {t("topology.stat.edges", { n: graph.edges.length })}
            {graph.gaps.length > 0 ? ` · ${t("topology.stat.gaps", { n: graph.gaps.length })}` : ""}
          </span>
          <span aria-hidden className="hidden h-3 w-px bg-line-subtle narrow:inline-block" />
          <div className="flex flex-wrap items-center gap-2.5">
            {LEGEND_TONES.map((tone) => (
              <span key={tone} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="inline-block size-2 rounded-full"
                  style={{ backgroundColor: TONE_COLOR_VAR[tone] }}
                />
                <span>{tKey(t, "topology.tone.", tone)}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="material-rim-subtle inline-flex items-center gap-1 rounded-full bg-surface/75 px-1.5 py-1 backdrop-blur-md">
          {focusedId ? (
            <Button
              size="sm"
              variant="ghost"
              icon={<X aria-hidden className="size-3.5" />}
              onClick={() => onFocusChange(null)}
            >
              {t("topology.controls.clearFocus")}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            aria-label={t("topology.controls.zoomOut")}
            icon={<Minus aria-hidden className="size-3.5" />}
            onClick={() => zoomAt(1 / ZOOM_STEP)}
          />
          <span
            aria-live="polite"
            aria-label={t("topology.controls.zoomLabel", { pct: zoomPct })}
            className="min-w-11 text-center font-mono text-2xs text-fg-secondary tabular-nums"
          >
            {zoomPct}%
          </span>
          <Button
            size="sm"
            variant="ghost"
            aria-label={t("topology.controls.zoomIn")}
            icon={<Plus aria-hidden className="size-3.5" />}
            onClick={() => zoomAt(ZOOM_STEP)}
          />
          <span aria-hidden className="mx-0.5 h-3.5 w-px bg-line-subtle" />
          <Button
            size="sm"
            variant="ghost"
            aria-label={t("topology.controls.fit")}
            icon={<Maximize2 aria-hidden className="size-3.5" />}
            onClick={fit}
          >
            {t("topology.controls.fit")}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={t("topology.controls.reset")}
            icon={<RotateCcw aria-hidden className="size-3.5" />}
            onClick={reset}
          >
            {t("topology.controls.reset")}
          </Button>
        </div>
      </div>

      {/* 无边界融合光场的纯 SVG 拓扑舞台 */}
      <div
        ref={containerRef}
        className="relative h-[540px] w-full overflow-hidden rounded-xl select-none"
      >
        <svg
          role="img"
          aria-label={t("topology.canvas.aria")}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={clsx(
            "block size-full touch-none",
            dragging ? "cursor-grabbing" : "cursor-grab",
          )}
        >
          <defs>
            {(["healthy", "expiring", "warning", "danger", "neutral"] as const).map((tone) => (
              <marker
                key={tone}
                id={`${markerPrefix}-arrow-${tone}`}
                viewBox="0 0 10 10"
                refX="8.5"
                refY="5"
                markerWidth="6.5"
                markerHeight="6.5"
                orient="auto-start-reverse"
              >
                <path d="M 1.5 1.8 L 8.5 5 L 1.5 8.2 z" fill={TONE_COLOR_VAR[tone]} />
              </marker>
            ))}
          </defs>

          <g transform={`translate(${viewport.x} ${viewport.y}) scale(${viewport.scale})`}>
            {/* 四层语义列标与极淡垂直呼吸引导线 */}
            {layout.columns.map((col, idx) => (
              <g key={col.layer}>
                {idx > 0 ? (
                  <line
                    x1={col.x - 56}
                    y1={28}
                    x2={col.x - 56}
                    y2={layout.bounds.height - 20}
                    stroke="var(--color-border-subtle)"
                    strokeOpacity={0.45}
                    strokeDasharray="2 6"
                  />
                ) : null}
                <rect
                  x={col.x}
                  y={16}
                  width={col.width}
                  height={24}
                  rx={12}
                  fill="var(--color-bg-surface)"
                  fillOpacity={0.72}
                  stroke="var(--color-border-subtle)"
                  strokeWidth={0.75}
                />
                <text
                  x={col.x + 12}
                  y={32}
                  fill="var(--color-text-secondary)"
                  fontSize="11"
                  fontWeight="600"
                  letterSpacing="0.06em"
                >
                  {tKey(t, "topology.layer.", col.layer).toUpperCase()}
                </text>
                <text
                  x={col.x + col.width - 12}
                  y={32}
                  textAnchor="end"
                  fill="var(--color-text-tertiary)"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                >
                  {col.count}
                </text>
              </g>
            ))}

            {/* 有向边层：底层语义弧线 + 健康态克制流光 */}
            {layout.edges.map(({ edge, path, labelX, labelY }) => {
              const isRelated = !lineage || lineage.relatedEdgeIds.has(edge.id);
              const opacity = lineage ? (isRelated ? 0.96 : 0.14) : 0.78;
              const strokeColor = TONE_COLOR_VAR[edge.tone];
              const strokeWidth = lineage && isRelated ? 2.2 : 1.5;
              const dashArray =
                edge.tone === "danger"
                  ? "3 5"
                  : edge.tone === "warning" || edge.tone === "expiring" || edge.directNoTls
                    ? "6 4"
                    : undefined;

              return (
                <g
                  key={edge.id}
                  data-topology-edge={edge.id}
                  data-tone={edge.tone}
                  data-related={isRelated ? "true" : "false"}
                  style={{ opacity, transition: "opacity 180ms ease" }}
                >
                  <path
                    d={path}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={strokeWidth}
                    strokeDasharray={dashArray}
                    strokeLinecap="round"
                    markerEnd={`url(#${markerPrefix}-arrow-${edge.tone})`}
                  />
                  {edge.tone === "healthy" && isRelated ? (
                    <path
                      d={path}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={strokeWidth + 0.6}
                      strokeDasharray="4 20"
                      strokeLinecap="round"
                      strokeOpacity={0.92}
                      className="topology-edge-flow"
                    />
                  ) : null}
                  {edge.label || edge.directNoTls ? (
                    <g transform={`translate(${labelX} ${labelY})`}>
                      <rect
                        x={-34}
                        y={-10}
                        width={68}
                        height={18}
                        rx={9}
                        fill="var(--color-bg-surface)"
                        fillOpacity={0.9}
                        stroke="var(--color-border-subtle)"
                        strokeWidth={0.75}
                      />
                      <text
                        x={0}
                        y={2.5}
                        textAnchor="middle"
                        fill="var(--color-text-secondary)"
                        fontSize="10"
                        fontFamily="var(--font-mono)"
                      >
                        {truncateText(edge.directNoTls ? t("topology.edge.noTls") : (edge.label ?? ""), 10)}
                      </text>
                    </g>
                  ) : null}
                </g>
              );
            })}

            {/* 节点层：克制语义底衬，保证暗色/曜光光斑下高对比可读 */}
            {layout.nodes.map((pn) => {
              const { node } = pn;
              const isFocused = focusedId === node.id;
              const isRelated = !lineage || lineage.relatedNodeIds.has(node.id);
              const opacity = lineage ? (isRelated ? 1 : 0.22) : 1;
              const toneColor = TONE_COLOR_VAR[node.tone];
              const ariaLabel = t("topology.node.aria", {
                layer: tKey(t, "topology.layer.", node.layer),
                label: node.label,
                tone: tKey(t, "topology.tone.", node.tone),
              });

              return (
                <g
                  key={node.id}
                  data-topology-node={node.id}
                  data-layer={node.layer}
                  data-tone={node.tone}
                  data-focused={isFocused ? "true" : "false"}
                  data-related={isRelated ? "true" : "false"}
                  role="button"
                  tabIndex={0}
                  aria-label={ariaLabel}
                  aria-pressed={isFocused}
                  transform={`translate(${pn.x} ${pn.y})`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onFocusChange(isFocused ? null : node.id);
                  }}
                  onKeyDown={(e) => handleNodeKeyDown(e, node)}
                  style={{ opacity, transition: "opacity 180ms ease", cursor: "pointer" }}
                  className="outline-none focus-visible:outline-none"
                >
                  {/* 聚焦高光外圈 */}
                  {isFocused ? (
                    <rect
                      x={-3}
                      y={-3}
                      width={pn.width + 6}
                      height={pn.height + 6}
                      rx={14}
                      fill="none"
                      stroke="var(--color-accent-text)"
                      strokeWidth={1.75}
                      strokeOpacity={0.85}
                    />
                  ) : null}

                  {/* 语义底衬（暗色光斑下防吃字） */}
                  <rect
                    x={0}
                    y={0}
                    width={pn.width}
                    height={pn.height}
                    rx={11}
                    fill="var(--color-bg-surface)"
                    fillOpacity={isFocused ? 0.98 : 0.92}
                    stroke={isFocused ? "var(--color-accent-text)" : "var(--color-border-default)"}
                    strokeWidth={isFocused ? 1.5 : 1}
                  />

                  {/* 左侧 3px 状态色锋线 */}
                  <rect
                    x={1}
                    y={10}
                    width={3}
                    height={pn.height - 20}
                    rx={1.5}
                    fill={toneColor}
                  />

                  {/* 节点主标题 */}
                  <text
                    x={14}
                    y={23}
                    fill="var(--color-text-primary)"
                    fontSize="13"
                    fontWeight="600"
                  >
                    {truncateText(node.label, 17)}
                  </text>

                  {/* 节点副标题 */}
                  <text
                    x={14}
                    y={42}
                    fill="var(--color-text-secondary)"
                    fontSize="11"
                    fontFamily="var(--font-mono)"
                  >
                    {truncateText(node.subtitle, 22)}
                  </text>

                  {/* 右上角状态点或短徽标 */}
                  {node.badgeText ? (
                    <g transform={`translate(${pn.width - 42} 11)`}>
                      <rect
                        x={0}
                        y={0}
                        width={32}
                        height={17}
                        rx={8.5}
                        fill={toneColor}
                        fillOpacity={0.18}
                        stroke={toneColor}
                        strokeOpacity={0.5}
                        strokeWidth={0.75}
                      />
                      <text
                        x={16}
                        y={12}
                        textAnchor="middle"
                        fill={toneColor}
                        fontSize="9.5"
                        fontWeight="600"
                        fontFamily="var(--font-mono)"
                      >
                        {node.badgeText}
                      </text>
                    </g>
                  ) : (
                    <g transform={`translate(${pn.width - 42} 13)`}>
                      <text
                        x={20}
                        y={9}
                        textAnchor="end"
                        fill="var(--color-text-tertiary)"
                        fontSize="9.5"
                        fontFamily="var(--font-mono)"
                      >
                        {layerShortMark(node.layer)}
                      </text>
                      <circle cx={28} cy={6} r={3.5} fill={toneColor} />
                    </g>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {/* 左下角极简操控提示 */}
        <p className="pointer-events-none absolute bottom-2 left-3 text-2xs text-fg-tertiary">
          {t("topology.controls.hint")}
        </p>
      </div>
    </div>
  );
}
