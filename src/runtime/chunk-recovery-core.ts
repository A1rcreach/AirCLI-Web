import { lazy, type ComponentType, type LazyExoticComponent } from "react";

const STORAGE_KEY_PREFIX = "ac:chunk-reload:";
export const DEFAULT_CHUNK_RELOAD_COOLDOWN_MS = 60_000;

const CHUNK_ERROR_PATTERNS: readonly RegExp[] = [
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /error loading dynamically imported module/i,
  /Loading chunk [\w-]+ failed/i,
  /Loading CSS chunk [\w-]+ failed/i,
  /ChunkLoadError/i,
  /Unable to preload CSS/i,
];

/** 识别浏览器/Vite 动态导入失效（通常是部署更新覆盖了旧 hash chunk）。 */
export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  if (typeof error === "string") {
    return CHUNK_ERROR_PATTERNS.some((re) => re.test(error));
  }
  if (typeof error === "object") {
    const rec = error as { name?: unknown; message?: unknown; payload?: unknown };
    if (typeof rec.name === "string" && /ChunkLoadError/i.test(rec.name)) return true;
    if (typeof rec.message === "string" && CHUNK_ERROR_PATTERNS.some((re) => re.test(rec.message as string))) {
      return true;
    }
    if (rec.payload !== undefined && rec.payload !== error) {
      return isChunkLoadError(rec.payload);
    }
  }
  return false;
}

export interface ChunkRecoveryOptions {
  readonly cooldownMs?: number;
  readonly now?: () => number;
  readonly getPathname?: () => string;
  readonly getStorage?: () => Storage | null;
  readonly reload?: () => void;
}

function defaultGetStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function defaultGetPathname(): string {
  try {
    return typeof window !== "undefined" ? window.location.pathname : "/";
  } catch {
    return "/";
  }
}

export function defaultReload(): void {
  if (typeof window !== "undefined") {
    window.location.reload();
  }
}

/**
 * 尝试触发受 60 秒单次防死循环守卫保护的静默重载：
 * - 若同 pathname 在 cooldownMs 内尚未自动重载过，写入时间戳并触发 reload()，返回 true；
 * - 若 60 秒内已触发过，或 sessionStorage 抛出 SecurityError 不可用，则安全降级返回 false 交由 UI 边界兜底。
 */
export function attemptChunkReload(options: ChunkRecoveryOptions = {}): boolean {
  const cooldownMs = options.cooldownMs ?? DEFAULT_CHUNK_RELOAD_COOLDOWN_MS;
  const now = (options.now ?? Date.now)();
  const pathname = (options.getPathname ?? defaultGetPathname)();
  const reload = options.reload ?? defaultReload;
  const key = `${STORAGE_KEY_PREFIX}${pathname}`;

  let storage: Storage | null;
  try {
    storage = (options.getStorage ?? defaultGetStorage)();
    if (!storage) return false;
    const raw = storage.getItem(key);
    if (raw !== null) {
      const last = Number(raw);
      if (Number.isFinite(last) && now - last < cooldownMs) {
        return false;
      }
    }
    storage.setItem(key, String(now));
  } catch {
    // 隐私模式/严格沙箱下 sessionStorage 可能抛 SecurityError：绝不盲目重载，安全交由 UI 边界
    return false;
  }

  reload();
  return true;
}

/**
 * 在应用入口安装 Vite 预加载失效监听器（vite:preloadError）。
 * 返回对称卸载函数，便于测试隔离清理。
 */
export function installChunkRecovery(options: ChunkRecoveryOptions = {}): () => void {
  if (typeof window === "undefined") return () => undefined;

  const onPreloadError = (event: Event) => {
    const payload = (event as Event & { payload?: unknown }).payload;
    if (payload !== undefined && !isChunkLoadError(payload)) {
      return;
    }
    event.preventDefault();
    attemptChunkReload(options);
  };

  window.addEventListener("vite:preloadError", onPreloadError);
  return () => {
    window.removeEventListener("vite:preloadError", onPreloadError);
  };
}

/**
 * 带动态导入自愈能力的 React.lazy 包装器：
 * 命中旧 hash chunk 404 时走同一 60 秒单次静默重载守卫；
 * 若已重载过仍失败，向上抛出交由 ChunkErrorBoundary 渲染优雅降级界面。
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithRecovery<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  options: ChunkRecoveryOptions = {},
): LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      return await importer();
    } catch (error) {
      if (isChunkLoadError(error) && attemptChunkReload(options)) {
        // 页面即将重载，挂起当前 Promise 避免重载前闪出错误边界
        return await new Promise<{ default: T }>(() => undefined);
      }
      throw error;
    }
  });
}

export interface ChunkErrorFallbackProps {
  readonly error: unknown;
  readonly isChunkError: boolean;
  readonly reload: () => void;
  readonly retry: () => void;
}

