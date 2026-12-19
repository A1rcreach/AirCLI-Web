import type { QueryClient } from "@tanstack/react-query";
import {
  createStorageStore,
  rawStringCodec,
  STORAGE_KEYS,
  type StorageBackend,
} from "../storage";
import type {
  FpsSnapshot,
  MaterialPerfState,
  MemorySnapshot,
  PerfPrefs,
  PerfSnapshot,
  QueryPerfSnapshot,
  WebVitalsSnapshot,
} from "./types";

const MAX_RECENT_SAMPLES = 50;
const FPS_WINDOW_MS = 1000;
/** 超过 25ms 的帧间隔记为一次掉帧（60Hz 单帧预算 16.67ms，留 1.5x 抖动余量） */
const FRAME_DROP_BUDGET_MS = 25;

export const PERF_SNAPSHOT_STORAGE_KEY = STORAGE_KEYS.perfSnapshot;

const snapshotStore = createStorageStore<string>({
  key: STORAGE_KEYS.perfSnapshot,
  fallback: "",
  codec: rawStringCodec,
});

interface LayoutShiftEntry extends PerformanceEntry {
  value?: number;
  hadRecentInput?: boolean;
}

interface PerformanceWithMemory extends Performance {
  memory?: {
    usedJSHeapSize: number;
    jsHeapSizeLimit: number;
  };
}

export interface WindowSample {
  fps: number;
  frameDropsInWindow: number;
  longTasksInWindow: number;
}

export function percentile(values: readonly number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx] ?? 0);
}

function readMemorySnapshot(): MemorySnapshot {
  const perf = typeof performance !== "undefined" ? (performance as PerformanceWithMemory) : undefined;
  const mem = perf?.memory;
  if (!mem || typeof mem.usedJSHeapSize !== "number" || typeof mem.jsHeapSizeLimit !== "number") {
    return { supported: false, usedJSHeapSize: null, jsHeapSizeLimit: null };
  }
  return {
    supported: true,
    usedJSHeapSize: mem.usedJSHeapSize,
    jsHeapSizeLimit: mem.jsHeapSizeLimit,
  };
}

function supportedEntryTypes(): readonly string[] {
  if (typeof PerformanceObserver === "undefined") return [];
  const types = PerformanceObserver.supportedEntryTypes;
  return Array.isArray(types) ? types : [];
}

/**
 * 轨 A：默认零开销门控性能采集器（严格只读观测，不修改渲染策略或触发降档）：
 * - 默认关闭（active === false）时不挂载任何 PerformanceObserver、不订阅 QueryCache、不调度 rAF；
 * - 仅当悬浮 HUD 开启或设置诊断页打开时激活采集：INP/LCP/CLS、FPS/掉帧、Long Tasks (>50ms)、
 *   请求延迟 p50/p95/p99 与缓存命中率；关闭后立即释放全部监听。
 */
export class PerfTelemetryCollector {
  private active = false;
  private webVitals: WebVitalsSnapshot = { lcpMs: null, cls: null, inpMs: null };
  private inpSamples: number[] = [];

  private currentFps: number | null = null;
  private frameDrops = 0;
  private droppedWindows = 0;
  private longTaskCount = 0;
  private maxLongTaskMs = 0;
  private sampleCount = 0;
  private longTasksInCurrentWindow = 0;
  private frameDropsInCurrentWindow = 0;

  private totalRequests = 0;
  private successCount = 0;
  private errorCount = 0;
  private activeCount = 0;
  private cacheHits = 0;
  private cacheMisses = 0;
  private recentDurations: number[] = [];
  private readonly inFlightStart = new Map<string, number>();

  private observers: PerformanceObserver[] = [];
  private unsubQueryCache: (() => void) | null = null;
  private rafId: number | null = null;
  private frameCount = 0;
  private windowStart = 0;
  private lastFrameTs = 0;
  private visibilityListener: (() => void) | null = null;

  private readonly onChange: () => void;
  private readonly onWindowSample?: (sample: WindowSample) => void;

  constructor(options: { onChange: () => void; onWindowSample?: (sample: WindowSample) => void }) {
    this.onChange = options.onChange;
    this.onWindowSample = options.onWindowSample;
  }

  isActive(): boolean {
    return this.active;
  }

  /** 按门控状态启用或彻底停止全部观测监听与帧采样循环。 */
  setTelemetryActive(enabled: boolean, queryClient?: QueryClient): void {
    if (enabled === this.active) {
      if (enabled && queryClient && !this.unsubQueryCache) {
        this.attachQueryCache(queryClient);
      }
      return;
    }

    this.active = enabled;
    if (!enabled) {
      this.detachAll();
      this.onChange();
      return;
    }

    this.attachPerformanceObservers();
    if (queryClient) {
      this.attachQueryCache(queryClient);
    }
    this.attachVisibilityListener();
    if (typeof document === "undefined" || document.visibilityState !== "hidden") {
      this.startRafLoop();
    }
    this.onChange();
  }

  /** 兼容测试与调用方的显式启动入口（等价于 setTelemetryActive(true, queryClient)）。 */
  startObservers(queryClient?: QueryClient): void {
    this.setTelemetryActive(true, queryClient);
  }

  setFrameSamplingEnabled(enabled: boolean): void {
    if (!this.active) return;
    if (!enabled) {
      this.stopRafLoop();
      return;
    }
    if (typeof document !== "undefined" && document.visibilityState === "hidden") {
      return;
    }
    this.startRafLoop();
  }

  setDroppedWindows(count: number): void {
    if (this.droppedWindows === count) return;
    this.droppedWindows = count;
    this.onChange();
  }

  private attachVisibilityListener(): void {
    if (typeof document === "undefined" || this.visibilityListener) return;
    this.visibilityListener = () => {
      if (document.visibilityState === "hidden") {
        this.stopRafLoop();
      } else if (this.active) {
        this.startRafLoop();
      }
    };
    document.addEventListener("visibilitychange", this.visibilityListener);
  }

  private attachPerformanceObservers(): void {
    if (typeof PerformanceObserver === "undefined") return;
    const supported = new Set(supportedEntryTypes());

    const observe = (type: string, opts: PerformanceObserverInit, handler: (entries: PerformanceEntry[]) => void) => {
      if (supported.size > 0 && !supported.has(type)) return;
      try {
        const obs = new PerformanceObserver((list) => {
          handler(list.getEntries());
        });
        obs.observe(opts);
        this.observers.push(obs);
      } catch {
        // 浏览器不支持该 entryType 时优雅跳过
      }
    };

    observe("largest-contentful-paint", { type: "largest-contentful-paint", buffered: true }, (entries) => {
      const last = entries[entries.length - 1];
      if (!last) return;
      this.webVitals = { ...this.webVitals, lcpMs: Math.round(last.startTime) };
      this.onChange();
    });

    observe("layout-shift", { type: "layout-shift", buffered: true }, (entries) => {
      let delta = 0;
      for (const entry of entries as LayoutShiftEntry[]) {
        if (!entry.hadRecentInput && typeof entry.value === "number") {
          delta += entry.value;
        }
      }
      if (delta > 0) {
        const nextCls = Number(((this.webVitals.cls ?? 0) + delta).toFixed(4));
        this.webVitals = { ...this.webVitals, cls: nextCls };
        this.onChange();
      }
    });

    observe("event", { type: "event", buffered: true }, (entries) => {
      let updated = false;
      for (const entry of entries) {
        if (entry.duration >= 16) {
          this.inpSamples.push(entry.duration);
          if (this.inpSamples.length > MAX_RECENT_SAMPLES) {
            this.inpSamples.shift();
          }
          updated = true;
        }
      }
      if (updated) {
        this.webVitals = { ...this.webVitals, inpMs: percentile(this.inpSamples, 98) };
        this.onChange();
      }
    });

    observe("longtask", { type: "longtask", buffered: true }, (entries) => {
      let updated = false;
      for (const entry of entries) {
        if (entry.duration > 50) {
          this.longTaskCount += 1;
          this.longTasksInCurrentWindow += 1;
          if (entry.duration > this.maxLongTaskMs) {
            this.maxLongTaskMs = Math.round(entry.duration);
          }
          updated = true;
        }
      }
      if (updated) {
        this.onChange();
      }
    });
  }

  private attachQueryCache(queryClient: QueryClient): void {
    const cache = queryClient.getQueryCache();
    this.unsubQueryCache?.();
    this.unsubQueryCache = cache.subscribe((event) => {
      const query = event.query;
      if (!query) return;
      const hash = query.queryHash;
      const fetchStatus = query.state.fetchStatus;

      if (event.type === "observerAdded" && query.state.dataUpdatedAt > 0 && fetchStatus === "idle") {
        this.cacheHits += 1;
        this.onChange();
        return;
      }

      if (fetchStatus === "fetching") {
        if (!this.inFlightStart.has(hash)) {
          this.inFlightStart.set(hash, typeof performance !== "undefined" ? performance.now() : Date.now());
          this.activeCount = this.inFlightStart.size;
          this.cacheMisses += 1;
          this.onChange();
        }
        return;
      }

      if (fetchStatus === "idle") {
        const startedAt = this.inFlightStart.get(hash);
        if (startedAt === undefined) return;
        this.inFlightStart.delete(hash);
        const now = typeof performance !== "undefined" ? performance.now() : Date.now();
        const duration = Math.max(0, Math.round(now - startedAt));

        this.totalRequests += 1;
        if (query.state.status === "error") {
          this.errorCount += 1;
        } else {
          this.successCount += 1;
        }
        this.recentDurations.push(duration);
        if (this.recentDurations.length > MAX_RECENT_SAMPLES) {
          this.recentDurations.shift();
        }
        this.activeCount = this.inFlightStart.size;
        this.onChange();
      }
    });
  }

  private startRafLoop(): void {
    if (this.rafId !== null || typeof requestAnimationFrame !== "function") return;
    this.frameCount = 0;
    this.windowStart = typeof performance !== "undefined" ? performance.now() : Date.now();
    this.lastFrameTs = this.windowStart;
    this.longTasksInCurrentWindow = 0;
    this.frameDropsInCurrentWindow = 0;

    const tick = (now: number) => {
      if (!this.active) {
        this.rafId = null;
        return;
      }
      if (this.lastFrameTs > 0 && now - this.lastFrameTs > FRAME_DROP_BUDGET_MS) {
        this.frameDrops += 1;
        this.frameDropsInCurrentWindow += 1;
      }
      this.lastFrameTs = now;
      this.frameCount += 1;

      const elapsed = now - this.windowStart;
      if (elapsed >= FPS_WINDOW_MS) {
        const fps = Math.max(0, Math.round((this.frameCount * 1000) / elapsed));
        const longTasksInWindow = this.longTasksInCurrentWindow;
        const frameDropsInWindow = this.frameDropsInCurrentWindow;
        this.currentFps = fps;
        this.sampleCount += 1;
        this.frameCount = 0;
        this.windowStart = now;
        this.longTasksInCurrentWindow = 0;
        this.frameDropsInCurrentWindow = 0;
        this.onWindowSample?.({ fps, frameDropsInWindow, longTasksInWindow });
        this.onChange();
      }
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  private stopRafLoop(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
    this.lastFrameTs = 0;
  }

  private detachAll(): void {
    this.stopRafLoop();
    for (const obs of this.observers) {
      try {
        obs.disconnect();
      } catch {
        // 忽略断开异常
      }
    }
    this.observers = [];
    this.unsubQueryCache?.();
    this.unsubQueryCache = null;
    if (this.visibilityListener && typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.visibilityListener);
      this.visibilityListener = null;
    }
  }

  getFpsSnapshot(): FpsSnapshot {
    return {
      currentFps: this.currentFps,
      frameDrops: this.frameDrops,
      droppedWindows: this.droppedWindows,
      longTaskCount: this.longTaskCount,
      maxLongTaskMs: this.maxLongTaskMs,
      sampleCount: this.sampleCount,
    };
  }

  getQuerySnapshot(): QueryPerfSnapshot {
    const sum = this.recentDurations.reduce((acc, v) => acc + v, 0);
    const totalLookups = this.cacheHits + this.cacheMisses;
    return {
      totalRequests: this.totalRequests,
      successCount: this.successCount,
      errorCount: this.errorCount,
      activeCount: this.activeCount,
      avgDurationMs: this.recentDurations.length > 0 ? Math.round(sum / this.recentDurations.length) : null,
      p50DurationMs: percentile(this.recentDurations, 50),
      p95DurationMs: percentile(this.recentDurations, 95),
      p99DurationMs: percentile(this.recentDurations, 99),
      cacheHits: this.cacheHits,
      cacheMisses: this.cacheMisses,
      cacheHitRate: totalLookups > 0 ? Math.round((this.cacheHits / totalLookups) * 100) : null,
      recentDurationsMs: [...this.recentDurations],
    };
  }

  buildSnapshot(material: MaterialPerfState, prefs: PerfPrefs): PerfSnapshot {
    return {
      capturedAt: new Date().toISOString(),
      observerActive: this.active,
      prefs: { ...prefs },
      webVitals: { ...this.webVitals },
      fps: this.getFpsSnapshot(),
      queries: this.getQuerySnapshot(),
      memory: readMemorySnapshot(),
      material,
    };
  }

  dispose(): void {
    this.active = false;
    this.detachAll();
  }
}

export function exportPerfSnapshot(snapshot: PerfSnapshot): string {
  return JSON.stringify(snapshot, null, 2);
}

/** 序列化并持久化性能快照到 localStorage（aircli.perf.snapshot.v1），返回格式化 JSON。 */
export function persistPerfSnapshot(snapshot: PerfSnapshot, storage?: StorageBackend): string {
  const json = exportPerfSnapshot(snapshot);
  if (storage) {
    createStorageStore<string>({
      key: STORAGE_KEYS.perfSnapshot,
      fallback: "",
      codec: rawStringCodec,
      backend: storage,
    }).set(json);
  } else {
    snapshotStore.set(json);
  }
  return json;
}

/** 读取最近一次持久化的性能快照 JSON（未存储时返回 null）。 */
export function loadPersistedPerfSnapshot(storage?: StorageBackend): string | null {
  const raw = storage
    ? createStorageStore<string>({
        key: STORAGE_KEYS.perfSnapshot,
        fallback: "",
        codec: rawStringCodec,
        backend: storage,
      }).get()
    : snapshotStore.get();
  return raw.length > 0 ? raw : null;
}
