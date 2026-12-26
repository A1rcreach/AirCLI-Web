import type { MaterialTier, SurfaceMode, ThemeName } from "../../primitive/theme/types";
import type { RenderStrategyId } from "../../primitive/render";
import type { RenderQualityLevel } from "./quality";
import type { PerfHudPlacement } from "./hudPlacement";

export interface PerfPrefs {
  /** 是否显示实时悬浮性能 HUD（默认关闭，关闭时零采样开销） */
  hudEnabled: boolean;
  /** 是否启用自适应材质降级守卫（默认开启） */
  autoDowngrade: boolean;
  /** 手动材质档位封顶（null 表示遵循自动探测与自适应守卫） */
  manualTierOverride: MaterialTier | null;
  /** 轨 A 浮窗落位：corner / edge / free 三态联合锚点 */
  hudPlacement: PerfHudPlacement;
  /** 轨 A 浮窗是否折叠为迷你徽章 */
  hudMinimized: boolean;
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
  /** 累计超过单帧预算（>25ms）的掉帧计数 */
  frameDrops: number;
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
  p50DurationMs: number | null;
  p95DurationMs: number | null;
  p99DurationMs: number | null;
  cacheHits: number;
  cacheMisses: number;
  /** 缓存命中率（0–100 百分比；无查询样本时为 null） */
  cacheHitRate: number | null;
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
  /** 启动期渲染能力对象推导的硬件材质档位上限 */
  capabilityMaxTier: MaterialTier;
  /** 启动期 DI 绑定的极光渲染策略 */
  renderStrategy: RenderStrategyId;
  /** 能力探测原因摘要 */
  capabilityReason: string;
  ceiling: MaterialTier | null;
  /** Layer 2 滞回质量调节器当前档位 */
  qualityLevel: RenderQualityLevel;
  /** Layer 3 硬下限挂起：极光着色器已卸载并回落 CSS 兜底层 */
  shaderSuspended: boolean;
  degraded: boolean;
  degradeReason: string | null;
}

export interface PerfSnapshot {
  capturedAt: string;
  /** 轨 A 观测采集器当前是否激活（默认关闭时为 false，零采样开销） */
  observerActive: boolean;
  prefs: PerfPrefs;
  webVitals: WebVitalsSnapshot;
  fps: FpsSnapshot;
  queries: QueryPerfSnapshot;
  memory: MemorySnapshot;
  material: MaterialPerfState;
}
