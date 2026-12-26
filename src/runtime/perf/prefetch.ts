import { useCallback, useEffect, useMemo, useState } from "react";

export interface NetworkConnectionLike {
  readonly saveData?: boolean;
}

export interface NavigatorConnectionLike {
  readonly connection?: NetworkConnectionLike;
}

function hasNavigatorConnection(nav: object): nav is NavigatorConnectionLike {
  if (!("connection" in nav)) return false;
  const conn = nav.connection;
  return typeof conn === "object" && conn !== null;
}

/** 检测用户是否启用了浏览器省流量模式（Data Saver）。 */
export function isSaveDataEnabled(nav?: NavigatorConnectionLike): boolean {
  if (nav) return nav.connection?.saveData === true;
  if (typeof navigator !== "undefined" && hasNavigatorConnection(navigator)) {
    return navigator.connection?.saveData === true;
  }
  return false;
}

export interface IntentPrefetchOptions {
  /** 预取唯一键（用于去重窗口与在途请求合并） */
  readonly key: string;
  /** 实际预取动作（路由 chunk + 数据 query 预热） */
  readonly prefetch: () => unknown;
  /** 悬停/聚焦防误触延迟（毫秒，默认 65ms） */
  readonly delayMs?: number;
  /** 同一 key 的去重冷却窗口（毫秒，默认 30_000ms） */
  readonly dedupeWindowMs?: number;
  /** 禁用开关（例如当前已在目标页或禁用导航项） */
  readonly enabled?: boolean;
  /** 可注入 navigator（单测模拟 saveData 用） */
  readonly nav?: NavigatorConnectionLike;
}

export interface IntentPrefetchHandlers {
  readonly onPointerEnter: () => void;
  readonly onPointerLeave: () => void;
  readonly onFocus: () => void;
  readonly onBlur: () => void;
}

interface PrefetchEntry {
  lastAt: number;
  inFlight: boolean;
}

/**
 * 全局预取去重注册表：跨组件实例共享短期冷却窗口与在途状态，
 * 避免同一主机卡或侧栏项被反复悬停触发重复网络请求。
 */
export class PrefetchRegistry {
  private readonly entries = new Map<string, PrefetchEntry>();

  canRun(key: string, dedupeWindowMs: number, now = Date.now()): boolean {
    const existing = this.entries.get(key);
    if (!existing) return true;
    if (existing.inFlight) return false;
    return now - existing.lastAt >= dedupeWindowMs;
  }

  run(key: string, task: () => unknown, dedupeWindowMs: number, now = Date.now()): boolean {
    if (!this.canRun(key, dedupeWindowMs, now)) return false;
    const entry: PrefetchEntry = { lastAt: now, inFlight: true };
    this.entries.set(key, entry);

    try {
      const result = task();
      if (result && typeof (result as Promise<unknown>).then === "function") {
        void Promise.resolve(result)
          .catch(() => undefined)
          .finally(() => {
            entry.inFlight = false;
            entry.lastAt = Date.now();
          });
      } else {
        entry.inFlight = false;
      }
    } catch {
      entry.inFlight = false;
    }
    return true;
  }

  clear(): void {
    this.entries.clear();
  }
}

export const defaultPrefetchRegistry = new PrefetchRegistry();

export function resetPrefetchRegistry(): void {
  defaultPrefetchRegistry.clear();
}

export interface IntentPrefetcherOptions {
  readonly key: string;
  readonly prefetch: () => unknown;
  readonly delayMs?: number;
  readonly dedupeWindowMs?: number;
  readonly enabled?: boolean;
  readonly nav?: NavigatorConnectionLike;
  readonly registry?: PrefetchRegistry;
  readonly now?: () => number;
}

/**
 * 悬停/聚焦意图预取控制器（去重 + 短延迟防扫过误触 + 尊重 saveData + 可逆激活租约）。
 */
export class IntentPrefetcher {
  private readonly registry: PrefetchRegistry;
  private readonly now: () => number;
  private options: IntentPrefetcherOptions;
  private timerId: ReturnType<typeof setTimeout> | null = null;
  /**
   * 激活租约：useIntentPrefetch 的 effect 挂载时 activate()、cleanup 时 deactivate()。
   * deactivate() 可逆——只停用并取消挂起定时器，StrictMode 重挂后再次 activate() 即可继续预取。
   * 初始为激活态，供脱离 React 直接构造的调用方使用。
   */
  private active = true;

  constructor(options: IntentPrefetcherOptions) {
    this.options = options;
    this.registry = options.registry ?? defaultPrefetchRegistry;
    this.now = options.now ?? (() => Date.now());
  }

  update(options: IntentPrefetcherOptions): void {
    this.options = options;
    if (options.enabled === false) {
      this.cancel();
    }
  }

  /** 签发激活租约：重新允许悬停/聚焦触发预取。 */
  activate(): void {
    this.active = true;
  }

  /** 撤销当前激活租约：取消尚未触发的防误触定时器并暂停接受新的预取；可被 activate() 恢复。 */
  deactivate(): void {
    this.active = false;
    this.cancel();
  }

  /** 指针进入或键盘聚焦：延时 delayMs 后执行预取；停用租约、省流量或禁用状态下直接跳过。 */
  schedule(): void {
    if (!this.active || this.options.enabled === false) return;
    if (isSaveDataEnabled(this.options.nav)) return;

    const dedupeWindowMs = this.options.dedupeWindowMs ?? 30_000;
    if (!this.registry.canRun(this.options.key, dedupeWindowMs, this.now())) return;

    this.cancel();
    const delayMs = this.options.delayMs ?? 65;
    if (delayMs <= 0) {
      this.execute();
      return;
    }
    this.timerId = setTimeout(() => {
      this.timerId = null;
      this.execute();
    }, delayMs);
  }

  /** 指针离开或失焦：取消尚未触发的防误触定时器。 */
  cancel(): void {
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  private execute(): void {
    if (!this.active || this.options.enabled === false) return;
    if (isSaveDataEnabled(this.options.nav)) return;
    const dedupeWindowMs = this.options.dedupeWindowMs ?? 30_000;
    this.registry.run(this.options.key, this.options.prefetch, dedupeWindowMs, this.now());
  }
}

/**
 * React 悬停/聚焦路由与数据预取 Hook：
 * 返回可直接展开到卡片或导航项上的指针与焦点事件处理器。
 */
export function useIntentPrefetch(options: IntentPrefetchOptions): IntentPrefetchHandlers {
  const { key, prefetch, delayMs, dedupeWindowMs, enabled, nav } = options;
  const [prefetcher] = useState(() => new IntentPrefetcher(options));

  useEffect(() => {
    prefetcher.update({ key, prefetch, delayMs, dedupeWindowMs, enabled, nav });
  }, [prefetcher, key, prefetch, delayMs, dedupeWindowMs, enabled, nav]);

  useEffect(() => {
    prefetcher.activate();
    return () => {
      // 只撤销本次挂载的激活租约并取消挂起定时器；StrictMode 重挂会再次 activate()
      prefetcher.deactivate();
    };
  }, [prefetcher]);

  const schedule = useCallback(() => {
    prefetcher.schedule();
  }, [prefetcher]);

  const cancel = useCallback(() => {
    prefetcher.cancel();
  }, [prefetcher]);

  return useMemo(
    () => ({
      onPointerEnter: schedule,
      onPointerLeave: cancel,
      onFocus: schedule,
      onBlur: cancel,
    }),
    [schedule, cancel],
  );
}
