import { useEffect, useMemo, useRef, useState } from "react";
import { healthDotClass } from "./world-topology-model";
import { clsx } from "clsx";
import { ArrowUpRight, Map, MapPin, RotateCw } from "lucide-react";
import type { Arc, COBEOptions, Globe, Marker } from "cobe";
import { useOptionalTheme } from "../../theme/theme-context";
import type { ThemeName } from "../../theme/types";
import { isMotionReduced } from "../../primitive/reduced-motion";
import {
  computeGlobeFocusAngles,
  latLonToGlobeAngles,
  type RegionCluster,
  type WorldHostHealth,
} from "../../primitive/geo";

export interface WorldOpticalGlobeProps {
  readonly clusters: readonly RegionCluster[];
  readonly selectedRegion?: string | null;
  readonly onSelectRegion?: (regionKey: string | null) => void;
  readonly onSelectHost?: (hostId: string) => void;
  readonly onFallbackTo2D?: () => void;
  readonly locale?: "zh" | "en";
  readonly className?: string;
}

interface GlobeThemePalette {
  readonly dark: number;
  readonly diffuse: number;
  readonly mapBrightness: number;
  readonly mapBaseBrightness: number;
  readonly baseColor: [number, number, number];
  readonly markerColor: [number, number, number];
  readonly glowColor: [number, number, number];
  readonly arcColor: [number, number, number];
  readonly onlineMarker: [number, number, number];
  readonly warningMarker: [number, number, number];
  readonly offlineMarker: [number, number, number];
}

function getGlobePalette(theme: ThemeName | undefined): GlobeThemePalette {
  switch (theme) {
    case "light":
      return {
        dark: 0,
        diffuse: 1.35,
        mapBrightness: 5.4,
        mapBaseBrightness: 0.06,
        baseColor: [0.95, 0.96, 0.99],
        markerColor: [0.23, 0.16, 1.0],
        glowColor: [0.76, 0.92, 1.0],
        arcColor: [0.36, 0.30, 0.96],
        onlineMarker: [0.06, 0.62, 0.44],
        warningMarker: [0.85, 0.47, 0.04],
        offlineMarker: [0.45, 0.50, 0.60],
      };
    case "glass":
      return {
        dark: 0,
        diffuse: 1.4,
        mapBrightness: 5.2,
        mapBaseBrightness: 0.08,
        baseColor: [0.88, 0.95, 0.99],
        markerColor: [0.05, 0.58, 0.88],
        glowColor: [0.68, 0.92, 1.0],
        arcColor: [0.08, 0.65, 0.92],
        onlineMarker: [0.06, 0.72, 0.50],
        warningMarker: [0.85, 0.47, 0.04],
        offlineMarker: [0.45, 0.52, 0.62],
      };
    case "violet":
      return {
        dark: 1,
        diffuse: 1.75,
        mapBrightness: 5.6,
        mapBaseBrightness: 0.05,
        baseColor: [0.16, 0.13, 0.24],
        markerColor: [0.84, 0.70, 0.99],
        glowColor: [0.66, 0.45, 0.96],
        arcColor: [0.80, 0.68, 0.99],
        onlineMarker: [0.20, 0.83, 0.60],
        warningMarker: [0.98, 0.75, 0.14],
        offlineMarker: [0.58, 0.64, 0.72],
      };
    case "slate":
      return {
        dark: 1,
        diffuse: 1.75,
        mapBrightness: 5.6,
        mapBaseBrightness: 0.05,
        baseColor: [0.11, 0.16, 0.22],
        markerColor: [0.49, 0.83, 0.99],
        glowColor: [0.32, 0.74, 0.95],
        arcColor: [0.49, 0.83, 0.99],
        onlineMarker: [0.20, 0.83, 0.60],
        warningMarker: [0.98, 0.75, 0.14],
        offlineMarker: [0.58, 0.64, 0.72],
      };
    case "lumen":
      return {
        dark: 1,
        diffuse: 1.9,
        mapBrightness: 7.4,
        mapBaseBrightness: 0.04,
        baseColor: [0.10, 0.13, 0.21],
        markerColor: [0.64, 0.88, 1.0],
        glowColor: [0.58, 0.78, 1.0],
        arcColor: [0.76, 0.68, 1.0],
        onlineMarker: [0.26, 0.88, 0.68],
        warningMarker: [0.98, 0.76, 0.18],
        offlineMarker: [0.54, 0.60, 0.70],
      };
    case "dark":
    default:
      // 极夜中性炭黑球体 + Dawn Rose 玫瑰粉微光点 + Daylight Ice 冰川青边缘辉光
      return {
        dark: 1,
        diffuse: 1.85,
        mapBrightness: 7.2,
        mapBaseBrightness: 0.04,
        baseColor: [0.16, 0.17, 0.22],
        markerColor: [1.0, 0.82, 0.89],
        glowColor: [0.76, 0.91, 0.99],
        arcColor: [1.0, 0.84, 0.90],
        onlineMarker: [0.24, 0.86, 0.64],
        warningMarker: [0.98, 0.75, 0.16],
        offlineMarker: [0.56, 0.62, 0.70],
      };
  }
}

function markerColorForHealth(
  health: WorldHostHealth,
  palette: GlobeThemePalette,
): [number, number, number] {
  if (health === "warning") return palette.warningMarker;
  if (health === "offline") return palette.offlineMarker;
  return palette.onlineMarker;
}

function shortestAngleDelta(from: number, to: number): number {
  const twoPi = Math.PI * 2;
  let diff = ((to - from) % twoPi + twoPi) % twoPi;
  if (diff > Math.PI) diff -= twoPi;
  return diff;
}

/**
 * 3D WebGL 光学点阵地球仪（基于 cobe v2 懒加载）：
 * - 默认自动朝向活跃集群（如东亚/东京），支持鼠标指针拖拽旋转与平滑惯性阻尼；
 * - 监听 visibilitychange，页面隐藏时自动暂停 rAF 渲染，零后台空转；
 * - 随主题自动切换深邃炭黑/珍珠白/冰晶液态玻璃三套光学材质，并绘制 Hub→Edge 3D 轨线；
 * - 若 WebGL 不可用，自动优雅降级并提示一键切回 2D 光学地图，绝不报错白屏。
 */
export function WorldOpticalGlobe({
  clusters,
  selectedRegion = null,
  onSelectRegion,
  onSelectHost,
  onFallbackTo2D,
  locale = "zh",
  className,
}: WorldOpticalGlobeProps) {
  const themeState = useOptionalTheme();
  const themeName = themeState?.theme;
  const palette = useMemo(() => getGlobePalette(themeName), [themeName]);

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [focusedKey, setFocusedKey] = useState<string | null>(selectedRegion);

  const initialAngles = useMemo(() => computeGlobeFocusAngles(clusters), [clusters]);
  const phiRef = useRef(initialAngles.phi);
  const thetaRef = useRef(initialAngles.theta);
  const targetPhiRef = useRef<number | null>(null);
  const targetThetaRef = useRef<number | null>(null);
  const draggingRef = useRef(false);
  const lastPointerRef = useRef({ x: 0, y: 0 });
  const autoRotateRef = useRef(true);

  const markers = useMemo<Marker[]>(
    () =>
      clusters.map((c) => ({
        id: c.region.key,
        location: [c.region.lat, c.region.lon],
        size: c.hasHub ? 0.088 : 0.062,
        color: markerColorForHealth(c.health, palette),
      })),
    [clusters, palette],
  );

  const arcs = useMemo<Arc[]>(() => {
    if (clusters.length < 2) return [];
    const hub = clusters.find((c) => c.hasHub) ?? clusters[0];
    if (!hub) return [];
    const list: Arc[] = [];
    for (const target of clusters) {
      if (target.region.key === hub.region.key) continue;
      list.push({
        id: `${hub.region.key}->${target.region.key}`,
        from: [hub.region.lat, hub.region.lon],
        to: [target.region.lat, target.region.lon],
        color: target.onlineCount > 0 ? palette.arcColor : palette.offlineMarker,
      });
    }
    return list;
  }, [clusters, palette]);

  // 选中地区变化时平滑旋转镜头朝向该地区
  useEffect(() => {
    const key = selectedRegion ?? focusedKey;
    if (!key) return;
    const cluster = clusters.find((c) => c.region.key === key);
    if (!cluster) return;
    const angles = latLonToGlobeAngles(cluster.region.lat, cluster.region.lon);
    targetPhiRef.current = angles.phi;
    targetThetaRef.current = angles.theta;
  }, [selectedRegion, focusedKey, clusters]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    let destroyed = false;
    let globe: Globe | null = null;
    let rafId = 0;
    let hidden = typeof document !== "undefined" && document.hidden;

    const getCanvasSize = () => {
      const rect = stage.getBoundingClientRect();
      const size = Math.max(220, Math.min(Math.round(rect.width || 320), Math.round(rect.height || 300)));
      return size;
    };

    const start = async () => {
      try {
        const mod = await import("cobe");
        if (destroyed || !canvasRef.current) return;
        const createGlobe = mod.default;
        const dpr = Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2);
        const size = getCanvasSize();

        const options: COBEOptions = {
          devicePixelRatio: dpr,
          width: size,
          height: size,
          phi: phiRef.current,
          theta: thetaRef.current,
          dark: palette.dark,
          diffuse: palette.diffuse,
          mapSamples: 18000,
          mapBrightness: palette.mapBrightness,
          mapBaseBrightness: palette.mapBaseBrightness,
          baseColor: palette.baseColor,
          markerColor: palette.markerColor,
          glowColor: palette.glowColor,
          markers,
          arcs,
          arcColor: palette.arcColor,
          arcWidth: 0.42,
          arcHeight: 0.24,
          markerElevation: 0.02,
          scale: 1.04,
          opacity: 0.96,
        };

        globe = createGlobe(canvasRef.current, options);
        setWebglFailed(false);

        const tick = () => {
          if (destroyed || !globe) return;
          if (!hidden) {
            if (targetPhiRef.current !== null && targetThetaRef.current !== null && !draggingRef.current) {
              const dPhi = shortestAngleDelta(phiRef.current, targetPhiRef.current);
              const dTheta = targetThetaRef.current - thetaRef.current;
              phiRef.current += dPhi * 0.11;
              thetaRef.current += dTheta * 0.11;
              if (Math.abs(dPhi) < 0.003 && Math.abs(dTheta) < 0.003) {
                phiRef.current = targetPhiRef.current;
                thetaRef.current = targetThetaRef.current;
                targetPhiRef.current = null;
                targetThetaRef.current = null;
              }
            } else if (!draggingRef.current && autoRotateRef.current && !isMotionReduced()) {
              phiRef.current += 0.0024;
            }

            globe.update({
              phi: phiRef.current,
              theta: thetaRef.current,
            });
          }
          rafId = window.requestAnimationFrame(tick);
        };

        rafId = window.requestAnimationFrame(tick);
      } catch {
        if (!destroyed) setWebglFailed(true);
      }
    };

    void start();

    const handleVisibility = () => {
      hidden = document.hidden;
    };
    document.addEventListener("visibilitychange", handleVisibility);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => {
        if (!globe) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const size = getCanvasSize();
        globe.update({
          width: size,
          height: size,
          devicePixelRatio: dpr,
        });
      });
      ro.observe(stage);
    }

    return () => {
      destroyed = true;
      document.removeEventListener("visibilitychange", handleVisibility);
      ro?.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
      try {
        globe?.destroy();
      } catch {
        // 忽略上下文已释放时的销毁异常
      }
    };
  }, [palette, markers, arcs]);

  const activeKey = selectedRegion ?? focusedKey;
  const activeCluster = useMemo(
    () => (activeKey ? clusters.find((c) => c.region.key === activeKey) ?? null : null),
    [activeKey, clusters],
  );

  const handleRegionClick = (key: string) => {
    const next = selectedRegion === key ? null : key;
    setFocusedKey(key);
    onSelectRegion?.(next);
  };

  if (webglFailed) {
    return (
      <div
        data-testid="world-globe-fallback"
        className={clsx(
          "flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center",
          className,
        )}
      >
        <p className="text-xs text-fg-secondary">
          {locale === "en"
            ? "WebGL is unavailable in this browser. Switch back to the 2D Natural Earth optical map."
            : "当前浏览器环境不支持 WebGL，可一键切回 2D Natural Earth 光学矢量地图。"}
        </p>
        {onFallbackTo2D ? (
          <button
            type="button"
            onClick={onFallbackTo2D}
            className="inline-flex items-center gap-1.5 rounded-full border border-(--card-border) bg-(--card-bg) px-3.5 py-1.5 text-xs font-medium text-fg transition-colors hover:border-accent-fg/50 hover:text-accent-fg"
          >
            <Map aria-hidden className="size-3.5 text-accent-fg" strokeWidth={1.75} />
            <span>{locale === "en" ? "Back to 2D Map" : "切回 2D 光学地图"}</span>
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div
      data-testid="world-optical-globe"
      className={clsx("relative flex h-full w-full items-center justify-center overflow-hidden", className)}
    >
      {/* 居中 3D 球体画布（支持指针拖拽旋转 + 柔和大气光晕） */}
      <div
        ref={stageRef}
        className="relative grid h-full w-full place-items-center"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute size-[340px] rounded-full opacity-60 blur-3xl"
          style={{
            background:
              "radial-gradient(circle, var(--map-ocean-glow) 0%, transparent 70%)",
          }}
        />
        <canvas
          ref={canvasRef}
          aria-label={locale === "en" ? "Interactive 3D Host Globe" : "交互式 3D 全球主机地球仪"}
          style={{ width: 292, height: 292 }}
          className="relative z-10 block mx-auto cursor-grab touch-none active:cursor-grabbing"
          onPointerDown={(e) => {
            draggingRef.current = true;
            autoRotateRef.current = false;
            targetPhiRef.current = null;
            targetThetaRef.current = null;
            lastPointerRef.current = { x: e.clientX, y: e.clientY };
            e.currentTarget.setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            const dx = e.clientX - lastPointerRef.current.x;
            const dy = e.clientY - lastPointerRef.current.y;
            lastPointerRef.current = { x: e.clientX, y: e.clientY };
            phiRef.current += dx * 0.008;
            thetaRef.current = Math.max(-0.62, Math.min(0.62, thetaRef.current + dy * 0.006));
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
          }}
        />
      </div>

      {/* 左侧悬浮活跃地区快速跳转胶囊（点击平滑旋转地球仪并筛选主机） */}
      {clusters.length > 0 ? (
        <div
          data-testid="world-globe-regions"
          className="pointer-events-none absolute bottom-3 left-3 z-20 flex max-w-[44%] flex-wrap items-center gap-1.5"
        >
          {clusters.map((c) => {
            const isSelected = selectedRegion === c.region.key;
            const label = locale === "en" ? c.region.nameEn : c.region.nameZh;
            return (
              <button
                key={c.region.key}
                type="button"
                onClick={() => handleRegionClick(c.region.key)}
                className={clsx(
                  "pointer-events-auto inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-2xs font-medium backdrop-blur-(--surface-blur) transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  isSelected
                    ? "border-accent-fg/60 bg-accent-soft/80 text-fg shadow-xs"
                    : "border-(--card-border) bg-(--card-bg) text-fg-secondary hover:border-line-strong hover:text-fg",
                )}
              >
                <span aria-hidden className={clsx("size-1.5 rounded-full", healthDotClass(c.health))} />
                <MapPin aria-hidden className="size-3 shrink-0 text-fg-tertiary" strokeWidth={1.75} />
                <span>{label}</span>
                <span className="font-mono text-[10px] tabular-nums text-fg-tertiary">
                  {c.onlineCount}/{c.hosts.length}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {/* 右下角轻提示 + 选中地区主机直达浮卡 */}
      <div className="pointer-events-none absolute right-3 bottom-3 z-20 flex flex-col items-end gap-2">
        {activeCluster ? (
          <div className="pointer-events-auto w-52 rounded-xl border border-(--card-border) bg-(--card-bg) p-2.5 shadow-(--elevation-3) backdrop-blur-(--surface-blur)">
            <div className="flex items-center justify-between gap-2 border-b border-line-subtle pb-1.5">
              <span className="truncate text-xs font-semibold text-fg">
                {locale === "en" ? activeCluster.region.nameEn : activeCluster.region.nameZh}
              </span>
              <span className="font-mono text-2xs tabular-nums text-fg-tertiary">
                {activeCluster.onlineCount}/{activeCluster.hosts.length}
              </span>
            </div>
            <ul className="mt-1.5 flex max-h-24 flex-col gap-0.5 overflow-y-auto">
              {activeCluster.hosts.slice(0, 4).map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    onClick={() => onSelectHost?.(h.id)}
                    className="group/row flex w-full items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left text-2xs transition-colors hover:bg-surface-hover"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        aria-hidden
                        className={clsx(
                          "size-1.5 shrink-0 rounded-full",
                          h.online ? "bg-state-success" : "bg-fg-tertiary",
                        )}
                      />
                      <span className="truncate font-medium text-fg">{h.name}</span>
                    </span>
                    <ArrowUpRight
                      aria-hidden
                      className="size-3 shrink-0 text-fg-tertiary opacity-70 transition-opacity group-hover/row:opacity-100"
                      strokeWidth={1.75}
                    />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="inline-flex items-center gap-1.5 rounded-full border border-(--card-border) bg-(--card-bg) px-2.5 py-1 text-[10px] text-fg-tertiary backdrop-blur-(--surface-blur)">
          <RotateCw aria-hidden className="size-2.5" strokeWidth={1.75} />
          <span>{locale === "en" ? "Drag to rotate" : "拖拽旋转地球仪"}</span>
        </div>
      </div>
    </div>
  );
}

export default WorldOpticalGlobe;
