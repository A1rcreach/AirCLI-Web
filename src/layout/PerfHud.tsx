import { lazy, Suspense, useCallback } from "react";
import { getPerfPrefs, updatePerfPrefs, usePerfPrefs } from "../primitive/perf/prefs";
import { PERF_HUD_HOTKEY } from "../primitive/perf/hudHotkey";
import { useShortcut } from "../primitive/keyboard";

// 浮窗主体（渲染、拖拽、吸附、徽章）独立成懒加载 chunk：默认关闭时不下载、不执行
const LazyPerfHudPanel = lazy(() => import("./PerfHudPanel").then((m) => ({ default: m.PerfHudPanel })));

/**
 * 轨 A 实时性能观测浮窗壳（纯观测者入口）：
 * - 常驻的只有一个轻量全局快捷键监听（Alt+Shift+P），与命令面板、设置页共用 prefs 单一状态源；
 * - hudEnabled === false 时返回 null：零采样订阅、零 DOM、页面不放置任何常驻触发按钮；
 * - 开启后才按需加载浮窗主体。
 */
export function PerfHud() {
  const { hudEnabled } = usePerfPrefs();

  const toggle = useCallback(() => {
    updatePerfPrefs({ hudEnabled: !getPerfPrefs().hudEnabled });
  }, []);
  // 经应用唯一的快捷键分发器登记；分发器对 Alt 组合键在输入控件内不触发
  useShortcut("perf-hud", PERF_HUD_HOTKEY, toggle);

  if (!hudEnabled) return null;
  return (
    <Suspense fallback={null}>
      <LazyPerfHudPanel />
    </Suspense>
  );
}
