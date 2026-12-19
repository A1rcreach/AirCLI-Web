import { useEffect, useRef, useState } from "react";
import type { ThemePlugin, ThemeRuntimeBundle } from "./types";

interface LoadedRuntime {
  readonly plugin: ThemePlugin;
  readonly bundle: ThemeRuntimeBundle;
}

/**
 * 复杂主题运行时按需加载器：
 * - 纯 Token 主题（未声明 loadRuntime）零异步开销，立即可用；
 * - 切换主题时，旧主题在首次渲染即退出生效并执行 onMount 清理函数，新主题加载期间无缝回退默认渲染器；
 * - 内置递增序号与取消标记，快速连续切换主题时自动丢弃过期 Promise，杜绝竞态污染。
 */
export function useThemeRuntime(plugin: ThemePlugin): ThemeRuntimeBundle | null {
  const [loaded, setLoaded] = useState<LoadedRuntime | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    const loader = plugin.loadRuntime;
    if (!loader) return;

    let cancelled = false;
    let cleanup: (() => void) | undefined;
    const seq = ++seqRef.current;

    void loader().then(
      (bundle) => {
        if (cancelled || seqRef.current !== seq) return;
        const maybeCleanup = bundle.onMount?.();
        if (typeof maybeCleanup === "function") cleanup = maybeCleanup;
        setLoaded({ plugin, bundle });
      },
      () => {
        // 加载异常时保持默认渲染器，不阻塞界面也不抛出未捕获拒绝
      },
    );

    return () => {
      cancelled = true;
      cleanup?.();
      cleanup = undefined;
    };
  }, [plugin]);

  return loaded && loaded.plugin === plugin ? loaded.bundle : null;
}
