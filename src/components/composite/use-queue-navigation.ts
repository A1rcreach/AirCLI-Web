import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigationKey, useShortcut } from "../../primitive/keyboard";

export interface UseQueueNavigationOptions<T> {
  /** 全局快捷键命名空间，用于去重登记 */
  id: string;
  items: readonly T[];
  getKey: (item: T) => string;
  /** 当前已打开详情的条目键；为 null 表示详情关闭 */
  activeKey: string | null;
  /** 打开或切换到某条详情 */
  onActivate: (item: T) => void;
  /** 关闭当前详情（Escape 时调用） */
  onDeactivate?: () => void;
  /** 是否启用键盘巡检（例如多 Tab 页面切到非队列 Tab 时关闭） */
  enabled?: boolean;
  /** 针对当前聚焦/活跃条目的单键快捷动作（如 m 标为已读、c 复制对象） */
  actionKey?: { key: string; run: (item: T) => void } | null;
}

export interface QueueNavigationState {
  focusedKey: string | null;
  setFocusedKey: (key: string | null) => void;
  activeIndex: number;
  total: number;
  hasPrev: boolean;
  hasNext: boolean;
  goPrev: () => void;
  goNext: () => void;
}

function hasBlockingOverlay(): boolean {
  if (typeof document === "undefined") return false;
  return Boolean(
    document.querySelector(
      '[role="alertdialog"], [role="menu"], [role="listbox"], [role="dialog"][aria-modal="true"]',
    ),
  );
}

function scrollRowIntoView(key: string) {
  if (typeof document === "undefined") return;
  const rows = document.querySelectorAll<HTMLElement>("[data-queue-row]");
  for (const row of rows) {
    if (row.dataset.queueRow === key) {
      row.scrollIntoView?.({ block: "nearest" });
      return;
    }
  }
}

/**
 * 队列型视图键盘巡检原语：
 * - J / ArrowDown 下一条，K / ArrowUp 上一条；详情打开时即时切换详情（零多余动画），详情关闭时移动聚焦态并滚动入视口；
 * - Enter 打开当前聚焦条目详情，Escape 关闭详情或清除聚焦态；
 * - 严格守卫输入控件（由 ShortcutProvider 统一判定 inEditable）与模态弹层/下拉菜单，绝不劫持按键。
 */
export function useQueueNavigation<T>({
  id,
  items,
  getKey,
  activeKey,
  onActivate,
  onDeactivate,
  enabled = true,
  actionKey = null,
}: UseQueueNavigationOptions<T>): QueueNavigationState {
  const [focusedKey, setFocusedKey] = useState<string | null>(null);

  const keys = useMemo(() => items.map(getKey), [items, getKey]);
  const activeIndex = activeKey ? keys.indexOf(activeKey) : -1;
  const effectiveKey = activeKey ?? (focusedKey && keys.includes(focusedKey) ? focusedKey : null);
  const currentIndex = effectiveKey ? keys.indexOf(effectiveKey) : -1;

  const step = useCallback(
    (delta: 1 | -1) => {
      if (!enabled || items.length === 0 || hasBlockingOverlay()) return;
      const nextIndex =
        currentIndex < 0
          ? delta > 0
            ? 0
            : items.length - 1
          : Math.min(items.length - 1, Math.max(0, currentIndex + delta));
      const target = items[nextIndex];
      if (!target) return;
      const nextKey = getKey(target);
      setFocusedKey(nextKey);
      scrollRowIntoView(nextKey);
      if (activeKey !== null) {
        onActivate(target);
      }
    },
    [enabled, items, currentIndex, getKey, activeKey, onActivate],
  );

  const goNext = useCallback(() => step(1), [step]);
  const goPrev = useCallback(() => step(-1), [step]);

  useShortcut(id + ".next", enabled ? "j" : null, goNext);
  useShortcut(id + ".prev", enabled ? "k" : null, goPrev);

  const extraKeyChar = enabled && actionKey ? actionKey.key : null;
  useShortcut(id + ".action", extraKeyChar, () => {
    if (!enabled || !actionKey || hasBlockingOverlay()) return;
    const idx = activeIndex >= 0 ? activeIndex : currentIndex;
    const item = idx >= 0 ? items[idx] : undefined;
    if (item) actionKey.run(item);
  });

  useNavigationKey((event, { inEditable }) => {
    if (!enabled || inEditable || hasBlockingOverlay()) return false;
    if (event.key === "ArrowDown") {
      if (items.length === 0) return false;
      step(1);
      return true;
    }
    if (event.key === "ArrowUp") {
      if (items.length === 0) return false;
      step(-1);
      return true;
    }
    if (event.key === "Enter") {
      if (items.length === 0 || activeKey !== null) return false;
      const target = event.target as HTMLElement | null;
      if (target && target.closest("button, a, summary") && !target.closest("[data-queue-row]")) {
        return false;
      }
      const item = currentIndex >= 0 ? items[currentIndex] : items[0];
      if (!item) return false;
      const key = getKey(item);
      setFocusedKey(key);
      onActivate(item);
      return true;
    }
    if (event.key === "Escape") {
      if (activeKey !== null && onDeactivate) {
        onDeactivate();
        return true;
      }
      if (focusedKey !== null) {
        setFocusedKey(null);
        return true;
      }
      return false;
    }
    return false;
  }, enabled);

  useEffect(() => {
    if (activeKey) scrollRowIntoView(activeKey);
  }, [activeKey]);

  const hasPrev = activeIndex > 0;
  const hasNext = activeIndex >= 0 && activeIndex < items.length - 1;

  return {
    focusedKey: activeKey ? null : focusedKey && keys.includes(focusedKey) ? focusedKey : null,
    setFocusedKey,
    activeIndex,
    total: items.length,
    hasPrev,
    hasNext,
    goPrev,
    goNext,
  };
}
