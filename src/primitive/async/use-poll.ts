import { useEffect } from "react";

/** 每隔 intervalMs 调一次 reload（标签页在后台时跳过）；状态卡这类“看着它变”的页面用。reload 要稳定，useResource 给的就是。 */
export function usePoll(reload: () => void, intervalMs: number): void {
  useEffect(() => {
    const id = setInterval(() => {
      if (!document.hidden) reload();
    }, intervalMs);
    return () => clearInterval(id);
  }, [reload, intervalMs]);
}
