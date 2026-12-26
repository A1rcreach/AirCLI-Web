import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ThemePlugin, ThemeRuntimeBundle } from "./types";

interface LoadedRuntime {
  readonly plugin: ThemePlugin;
  readonly bundle: ThemeRuntimeBundle;
}

const preloadedBundles = new WeakMap<ThemePlugin, ThemeRuntimeBundle>();
const inflightLoads = new WeakMap<ThemePlugin, Promise<ThemeRuntimeBundle | null>>();

/**
 * 预加载主题懒加载运行时包（如 glass 折射皮肤与 glass-pack.css）：
 * 供 ThemeTransitionOrchestrator 在截图与切换前作为就绪门控调用，彻底消除懒包切换时的 FOUC。
 * 同一插件在途请求自动合并去重；支持外部 AbortSignal 取消等待；加载失败静默回落为 null，不阻塞主题切换。
 */
function waitWithSignal<T>(promise: Promise<T | null>, signal?: AbortSignal): Promise<T | null> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.resolve(null);
  return new Promise<T | null>((resolve) => {
    const onAbort = () => resolve(null);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(signal.aborted ? null : value);
      },
      () => {
        signal.removeEventListener("abort", onAbort);
        resolve(null);
      },
    );
  });
}

export async function preloadThemeRuntime(
  plugin: ThemePlugin,
  signal?: AbortSignal,
): Promise<ThemeRuntimeBundle | null> {
  if (plugin.runtime) return plugin.runtime;
  const loader = plugin.loadRuntime;
  if (!loader || signal?.aborted) return null;

  const cached = preloadedBundles.get(plugin);
  if (cached) return cached;

  let shared = inflightLoads.get(plugin);
  if (!shared) {
    // 共享在途模块加载不受单个调用方 AbortSignal 毒化：快速连切 Glass → Light → Glass 时，
    // 前一次取消仅提前退出自身等待，后续切回仍复用并命中完整的预加载结果。
    const controller = new AbortController();
    shared = loader(controller.signal)
      .then((bundle) => {
        preloadedBundles.set(plugin, bundle);
        return bundle;
      })
      .catch(() => null)
      .finally(() => {
        if (inflightLoads.get(plugin) === shared) {
          inflightLoads.delete(plugin);
        }
      });
    inflightLoads.set(plugin, shared);
  }

  return waitWithSignal(shared, signal);
}

/**
 * 复杂主题运行时按需加载器：
 * - 纯 Token 主题（未声明 loadRuntime）零异步开销，立即可用；
 * - 若已由 ThemeTransitionOrchestrator 预先加载（preloadedBundles 命中），首帧同步返回运行时包，零 FOUC、零 Tier 跳变；
 * - 切换主题时，旧主题在首次渲染即退出生效并执行 onMount 清理函数，新主题加载期间无缝回退默认渲染器；
 * - 内置 AbortController + 递增代次号（seqRef），快速连续切换主题时立即中断并丢弃过期 Promise，杜绝竞态污染。
 */
export function useThemeRuntime(plugin: ThemePlugin): ThemeRuntimeBundle | null {
  const preloaded = plugin.runtime ?? preloadedBundles.get(plugin) ?? null;
  const [loaded, setLoaded] = useState<LoadedRuntime | null>(() =>
    preloaded ? { plugin, bundle: preloaded } : null,
  );
  const seqRef = useRef(0);

  useEffect(() => {
    if (preloaded) return;
    const loader = plugin.loadRuntime;
    if (!loader) return;

    const controller = new AbortController();
    const seq = ++seqRef.current;

    void loader(controller.signal).then(
      (bundle) => {
        if (controller.signal.aborted || seqRef.current !== seq) return;
        preloadedBundles.set(plugin, bundle);
        setLoaded({ plugin, bundle });
      },
      () => {
        // 加载异常或取消时保持默认渲染器，不阻塞界面也不抛出未捕获拒绝
      },
    );

    return () => {
      controller.abort();
    };
  }, [plugin, preloaded]);

  const activeBundle = preloaded ?? (loaded && loaded.plugin === plugin ? loaded.bundle : null);

  useLayoutEffect(() => {
    if (!activeBundle) return;
    const maybeCleanup = activeBundle.onMount?.();
    return () => {
      if (typeof maybeCleanup === "function") maybeCleanup();
    };
  }, [plugin, activeBundle]);

  return activeBundle;
}
