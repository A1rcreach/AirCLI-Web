import type { MaterialTier, SurfaceMode, ThemeName } from "../../theme/types";

export interface PerfPrefs {
  /** 是否显示实时悬浮性能 HUD（默认关闭，关闭时零渲染开销） */
  hudEnabled: boolean;
  /** 是否启用自适应材质降级守卫（默认开启） */
  autoDowngrade: boolean;
  /** 手动材质档位封顶（null 表示遵循自动探测与自适应守卫） */
  manualTierOverride: MaterialTier | null;
}

export interface WebVitalsSnapshot {
  /** Largest Contentful Paint（毫秒） */
  lcpMs: number | null;
  /** Cumulative Layout Shift（累计无单位分数） */
  cls: number | null;
  /** Interaction to Next Paint 近似 P98/最大交互耗时（毫秒） */
  inpMs: number | null;
}

export interface FpsSnapshot {
  /** 最近 1 秒滑动窗口的实时帧率 */
  currentFps: number | null;
  /** 连续低帧率或高阻塞采样窗口计数 */
  droppedWindows: number;
  /** 累计捕获的 Long Task（>50ms）次数 */
  longTaskCount: number;
  /** 捕获到的最大 Long Task 阻塞时长（毫秒） */
  maxLongTaskMs: number;
  /** 已完成的 FPS 采样窗口总数 */
  sampleCount: number;
}

export interface QueryPerfSnapshot {
  totalRequests: number;
  successCount: number;
  errorCount: number;
  activeCount: number;
  avgDurationMs: number | null;
  p95DurationMs: number | null;
  recentDurationsMs: readonly number[];
}

export interface MemorySnapshot {
  supported: boolean;
  usedJSHeapSize: number | null;
  jsHeapSizeLimit: number | null;
}

export interface MaterialPerfState {
  theme: ThemeName;
  surfaceMode: SurfaceMode;
  materialTier: MaterialTier;
  ceiling: MaterialTier | null;
  degraded: boolean;
  degradeReason: string | null;
}

export interface PerfSnapshot {
  capturedAt: string;
  prefs: PerfPrefs;
  webVitals: WebVitalsSnapshot;
  fps: FpsSnapshot;
  queries: QueryPerfSnapshot;
  memory: MemorySnapshot;
  material: MaterialPerfState;
}
