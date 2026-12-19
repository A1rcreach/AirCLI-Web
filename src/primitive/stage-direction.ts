import { useSyncExternalStore } from "react";

/**
 * 主舞台横向切换方向提示（仅用于单机顶栏 ‹ / › 切主机时的空间连续微移）。
 * 外部 store 驱动，StageView 在切换完成后的 effect 中归零，无任何 render 期 ref 读写。
 */

export type StageDirection = -1 | 0 | 1;

let currentDirection: StageDirection = 0;
const listeners = new Set<() => void>();

function notify(): void {
  for (const l of listeners) l();
}

/** 在触发单机左右切换导航前写入方向（-1 = 上一台，1 = 下一台） */
export function setStageDirection(dir: StageDirection): void {
  if (currentDirection === dir) return;
  currentDirection = dir;
  notify();
}

/** 切页提交后归零，避免影响后续常规导航 */
export function clearStageDirection(): void {
  if (currentDirection === 0) return;
  currentDirection = 0;
  notify();
}

export function useStageDirection(): StageDirection {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    () => currentDirection,
    () => 0,
  );
}
