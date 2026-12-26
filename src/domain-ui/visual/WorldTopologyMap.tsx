import {
  Suspense,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { clsx } from "clsx";
import { Compass, Globe, Map as MapIcon, Orbit } from "lucide-react";
import {
  GEO_MAP_VIEWBOX,
  GLOBAL_VIEWBOX,
  computeFocusViewBox,
  formatViewBox,
  getCachedWorldAtlas50m,
  getGraticulePath,
  getSpherePath,
  loadWorldAtlas50m,
  placeCalloutLabels,
  type GeoCountryFeature,
  type ViewBoxRect,
  type WorldAtlas50mData,
  type WorldHostHealth,
  type WorldMapHost,
} from "../../primitive/geo";
import { CINEMATIC_EASE, loadGsap } from "../../runtime/motion";
import { isMotionReduced } from "../../primitive/reduced-motion";
import { useHydrationReady } from "../../runtime/perf";
import { ChunkErrorBoundary, lazyWithRecovery } from "../../runtime/chunk-recovery";
import { buildWorldTopologyModel, type WorldMapMode } from "./world-topology-model";
import { WorldTopology2DCanvas } from "./WorldTopology2DCanvas";
import { useTopologyPopoverState } from "./useTopologyPopoverState";
import { WorldTopologyPopover } from "./WorldTopologyPopover";

export type { WorldHostHealth, WorldMapHost, WorldMapMode };

const LazyWorldOpticalGlobe = lazyWithRecovery(() => import("./WorldOpticalGlobe"));

export interface WorldTopologyMapProps {
  readonly hosts: readonly WorldMapHost[];
  /** 当前选中的地区 key（例如 "jp-tokyo"） */
  readonly selectedRegion?: string | null;
  /** 点击地区点位时回调（再次点击已选中地区时传入 null 取消筛选） */
  readonly onSelectRegion?: (regionKey: string | null) => void;
  /** 点击悬浮气泡里的某台主机时回调 */
  readonly onSelectHost?: (hostId: string) => void;
  /** 受控维度模式（2D Natural Earth 地图 / 3D cobe 点阵地球仪） */
  readonly mode?: WorldMapMode;
  readonly onModeChange?: (mode: WorldMapMode) => void;
  readonly title?: ReactNode;
  readonly subtitle?: ReactNode;
  readonly locale?: "zh" | "en";
  readonly className?: string;
}

/**
 * v17 旗舰双模光学地理引擎（WorldTopologyMap）：
 * - 2D 旗舰模式（默认）：d3-geo Natural Earth 自然地球投影 + 异步懒加载 world-atlas 50m 高精度国家轮廓 + 球面经纬网；
 * - 3D 旗舰模式（按需懒加载）：cobe WebGL 点阵地球仪，支持拖拽旋转、3D 轨线与地区一键聚焦；
 * - 2D 模式下默认舒展全球全览，右上角支持「聚焦集群 / 全球全览」GSAP 平滑缩放与「2D / 3D」一键切换。
 */
export function WorldTopologyMap({
  hosts,
  selectedRegion = null,
  onSelectRegion,
  onSelectHost,
  mode: controlledMode,
  onModeChange,
  title,
  locale = "zh",
  className,
}: WorldTopologyMapProps) {
  const uid = useId().replace(/:/g, "");
  const svgRef = useRef<SVGSVGElement>(null);
  const currentVbRef = useRef<ViewBoxRect | null>(null);
  // 2D / 3D 浮窗展示态由 useTopologyPopoverState 统一托管，与 selectedRegion 筛选态完全解耦
  const [viewMode, setViewMode] = useState<"global" | "focus">("global");
  const globeHydrated = useHydrationReady(2);
  const [uncontrolledMode, setUncontrolledMode] = useState<WorldMapMode>("2d");
  const [globeChunkFailed, setGlobeChunkFailed] = useState(false);
  const [atlas, setAtlas] = useState<WorldAtlas50mData | null>(() => getCachedWorldAtlas50m());

  const activeMode: WorldMapMode = controlledMode ?? uncontrolledMode;
  const setActiveMode = (next: WorldMapMode) => {
    if (controlledMode === undefined) setUncontrolledMode(next);
    onModeChange?.(next);
  };

  useEffect(() => {
    if (atlas) return;
    let alive = true;
    void loadWorldAtlas50m().then((data) => {
      if (alive) setAtlas(data);
    });
    return () => {
      alive = false;
    };
  }, [atlas]);

  const spherePath = useMemo(() => getSpherePath(), []);
  const graticulePath = useMemo(() => getGraticulePath(), []);

  const { clusters, litCountries, arcs, onlineTotal, glowCenter } = useMemo(
    () => buildWorldTopologyModel(hosts),
    [hosts],
  );

  const focusResult = useMemo(
    () => computeFocusViewBox(clusters, selectedRegion),
    [clusters, selectedRegion],
  );

  const popover = useTopologyPopoverState({
    clusters,
    modeKey: activeMode,
  });

  const targetViewBox =
    viewMode === "focus" && focusResult.isZoomed ? focusResult.viewBox : GLOBAL_VIEWBOX;

  // 平滑 GSAP 镜头缩放（2D 模式下生效；减弱动态或测试环境下瞬间对齐）
  useEffect(() => {
    if (activeMode !== "2d") return;
    const svg = svgRef.current;
    if (!svg) return;
    const prev = currentVbRef.current;
    if (!prev || clusters.length === 0) {
      svg.setAttribute("viewBox", formatViewBox(targetViewBox));
      if (clusters.length > 0) currentVbRef.current = targetViewBox;
      return;
    }
    if (
      Math.abs(prev.x - targetViewBox.x) < 0.2 &&
      Math.abs(prev.y - targetViewBox.y) < 0.2 &&
      Math.abs(prev.w - targetViewBox.w) < 0.2 &&
      Math.abs(prev.h - targetViewBox.h) < 0.2
    ) {
      svg.setAttribute("viewBox", formatViewBox(targetViewBox));
      currentVbRef.current = targetViewBox;
      return;
    }

    if (isMotionReduced()) {
      svg.setAttribute("viewBox", formatViewBox(targetViewBox));
      currentVbRef.current = targetViewBox;
      return;
    }

    let cancelled = false;
    const state = { ...prev };
    void loadGsap().then((gsap) => {
      if (cancelled || !svgRef.current) return;
      gsap.to(state, {
        x: targetViewBox.x,
        y: targetViewBox.y,
        w: targetViewBox.w,
        h: targetViewBox.h,
        duration: 0.72,
        ease: CINEMATIC_EASE.optical,
        onUpdate: () => {
          svgRef.current?.setAttribute("viewBox", formatViewBox(state));
        },
        onComplete: () => {
          currentVbRef.current = targetViewBox;
        },
      });
    });

    return () => {
      cancelled = true;
      currentVbRef.current = targetViewBox;
    };
  }, [activeMode, targetViewBox, clusters.length]);

  const labels = useMemo(
    () => placeCalloutLabels(clusters, locale, targetViewBox),
    [clusters, locale, targetViewBox],
  );

  const zoomScale = targetViewBox.w / GEO_MAP_VIEWBOX.width;
  const strokeScale = Math.max(0.36, Math.sqrt(zoomScale));
  const beaconScale = Math.max(0.42, Math.min(1, zoomScale * 1.08));

  const orderedCountries = useMemo(() => {
    if (!atlas) return null;
    const unlit: GeoCountryFeature[] = [];
    const lit: GeoCountryFeature[] = [];
    for (const c of atlas.countries) {
      if (c.code && litCountries.has(c.code)) lit.push(c);
      else unlit.push(c);
    }
    return { unlit, lit };
  }, [atlas, litCountries]);

  const activeKey = popover.openClusterKey ?? selectedRegion;
  const activeCluster = popover.activeCluster;

  const summaryText =
    locale === "en"
      ? `${clusters.length} Regions · ${onlineTotal} / ${hosts.length} Online`
      : `点亮地区 ${clusters.length} · 在线 ${onlineTotal} / ${hosts.length}`;

  const toggleLabel =
    viewMode === "focus"
      ? locale === "en"
        ? "Global View"
        : "全球全览"
      : locale === "en"
        ? "Focus Cluster"
        : "聚焦集群";

  const handleSelectCluster = (key: string) => {
    const next = selectedRegion === key ? null : key;
    popover.onBeaconTogglePin(key);
    onSelectRegion?.(next);
  };

  const popoverLeftPct = activeCluster
    ? Math.min(82, Math.max(18, ((activeCluster.x - targetViewBox.x) / targetViewBox.w) * 100))
    : 50;
  const popoverTopPct = activeCluster
    ? Math.max(14, ((activeCluster.y - targetViewBox.y) / targetViewBox.h) * 100)
    : 45;

  return (
    <section
      data-part="world-topology-map"
      data-map-mode={activeMode}
      data-view-mode={viewMode}
      aria-label={typeof title === "string" ? title : locale === "en" ? "Global Host Topology" : "全球主机拓扑"}
      onKeyDown={popover.onKeyDown}
      className={clsx("relative flex flex-col overflow-hidden select-none", className)}
    >
      {/* 右上角轻盈悬浮光学控制带：态势胶囊 + 2D/3D 维度切换 + 全球/聚焦视角切换 */}
      <div className="pointer-events-none absolute top-2.5 right-3 z-20 flex flex-wrap items-center justify-end gap-1.5">
        <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-(--card-border) bg-(--card-bg) px-3 py-1 backdrop-blur-(--surface-blur) shadow-xs">
          <Globe aria-hidden className="size-3 shrink-0 text-fg-tertiary" strokeWidth={1.75} />
          <span className="text-2xs font-medium text-fg-secondary">
            {title ?? (locale === "en" ? "Global Topology" : "全球主机拓扑")}
          </span>
          <span aria-hidden className="h-2.5 w-px bg-line-subtle" />
          <span
            data-testid="world-map-summary"
            className="inline-flex shrink-0 items-center gap-1.5 font-mono text-2xs tabular-nums text-fg"
          >
            <span
              aria-hidden
              className={clsx(
                "size-1.5 rounded-full",
                onlineTotal > 0 ? "bg-state-success animate-breathe" : "bg-fg-tertiary",
              )}
            />
            {summaryText}
          </span>
        </div>

        {/* 2D 光学地图 / 3D 地球仪切换分段胶囊 */}
        <div
          role="group"
          aria-label={locale === "en" ? "Map dimension" : "地图维度切换"}
          className="pointer-events-auto inline-flex items-center rounded-full border border-(--card-border) bg-(--card-bg) p-0.5 backdrop-blur-(--surface-blur) shadow-xs"
        >
          <button
            type="button"
            data-testid="world-map-mode-2d"
            aria-pressed={activeMode === "2d"}
            onClick={() => setActiveMode("2d")}
            className={clsx(
              "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-2xs font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              activeMode === "2d"
                ? "bg-inset text-fg shadow-2xs"
                : "text-fg-tertiary hover:text-fg",
            )}
          >
            <MapIcon aria-hidden className="size-3" strokeWidth={1.75} />
            <span>{locale === "en" ? "2D Map" : "2D 地图"}</span>
          </button>
          <button
            type="button"
            data-testid="world-map-mode-3d"
            aria-pressed={activeMode === "3d"}
            onClick={() => setActiveMode("3d")}
            className={clsx(
              "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-2xs font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              activeMode === "3d"
                ? "bg-inset text-fg shadow-2xs"
                : "text-fg-tertiary hover:text-fg",
            )}
          >
            <Orbit aria-hidden className="size-3" strokeWidth={1.75} />
            <span>{locale === "en" ? "3D Globe" : "3D 地球仪"}</span>
          </button>
        </div>

        {activeMode === "2d" && clusters.length > 0 && focusResult.isZoomed ? (
          <button
            type="button"
            data-testid="world-map-view-toggle"
            onClick={() => setViewMode((m) => (m === "focus" ? "global" : "focus"))}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-(--card-border) bg-(--card-bg) px-3 py-1 text-2xs font-medium text-fg backdrop-blur-(--surface-blur) shadow-xs transition-colors duration-fast hover:border-accent-fg/50 hover:text-accent-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Compass aria-hidden className="size-3 text-accent-fg" strokeWidth={1.75} />
            <span>{toggleLabel}</span>
          </button>
        ) : null}
      </div>

      {/* 主舞台：2D Natural Earth 50m 光学矢量地图 或 3D cobe WebGL 地球仪 */}
      {globeChunkFailed && activeMode === "2d" ? (
        <div
          role="status"
          data-testid="world-globe-chunk-fallback"
          className="pointer-events-auto absolute bottom-3 left-3 z-20 inline-flex items-center gap-2 rounded-full border border-(--card-border) bg-(--card-bg) px-3 py-1 text-2xs text-fg-secondary backdrop-blur-(--surface-blur) shadow-xs"
        >
          <span>
            {locale === "en"
              ? "3D globe module updated — showing 2D map"
              : "3D 地球仪模块已更新，已自动切换为 2D 地图"}
          </span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="font-medium text-accent-fg underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {locale === "en" ? "Reload latest UI" : "重新加载最新界面"}
          </button>
        </div>
      ) : null}

      {activeMode === "3d" ? (
        <div className="relative flex-1 min-h-0 w-full">
          {globeHydrated ? (
            <ChunkErrorBoundary
              onError={() => {
                setGlobeChunkFailed(true);
                setActiveMode("2d");
              }}
              fallback={({ reload }) => (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-xs text-fg-tertiary">
                  <span>
                    {locale === "en"
                      ? "Failed to load 3D globe module."
                      : "3D 光学地球仪模块加载失败。"}
                  </span>
                  <button
                    type="button"
                    onClick={reload}
                    className="rounded-full border border-(--card-border) bg-(--card-bg) px-3 py-1 text-2xs font-medium text-accent-fg hover:border-accent-fg/50"
                  >
                    {locale === "en" ? "Reload latest UI" : "重新加载最新界面"}
                  </button>
                </div>
              )}
            >
              <Suspense
                fallback={
                  <div className="flex h-full w-full items-center justify-center text-xs text-fg-tertiary">
                    {locale === "en" ? "Loading 3D optical globe..." : "正在加载 3D 光学地球仪…"}
                  </div>
                }
              >
                <LazyWorldOpticalGlobe
                  clusters={clusters}
                  selectedRegion={selectedRegion}
                  onSelectRegion={onSelectRegion}
                  onSelectHost={onSelectHost}
                  onFallbackTo2D={() => setActiveMode("2d")}
                  locale={locale}
                />
              </Suspense>
            </ChunkErrorBoundary>
          ) : (
            <div aria-hidden data-hydration-placeholder="world-globe" className="h-full w-full" />
          )}
        </div>
      ) : (
        <div className="relative flex-1 min-h-0 w-full">
          <WorldTopology2DCanvas
            svgRef={svgRef}
            uid={uid}
            locale={locale}
            targetViewBox={targetViewBox}
            glowCenter={glowCenter}
            spherePath={spherePath}
            graticulePath={graticulePath}
            orderedCountries={orderedCountries}
            arcs={arcs}
            clusters={clusters}
            labels={labels}
            selectedRegion={selectedRegion}
            hoveredKey={popover.hoveredKey}
            activeKey={activeKey}
            strokeScale={strokeScale}
            beaconScale={beaconScale}
            onBeaconEnter={popover.onBeaconEnter}
            onBeaconLeave={popover.onBeaconLeave}
            onBeaconFocus={popover.onBeaconFocus}
            onBeaconBlur={popover.onBeaconBlur}
            onSelectCluster={handleSelectCluster}
            onBackgroundClick={popover.onCanvasBackgroundClick}
          />

          <WorldTopologyPopover
            cluster={activeCluster}
            placement="anchored"
            leftPct={popoverLeftPct}
            topPct={popoverTopPct}
            locale={locale}
            onSelectHost={onSelectHost}
            onMouseEnter={popover.onPopoverEnter}
            onMouseLeave={popover.onPopoverLeave}
          />
        </div>
      )}
    </section>
  );
}
