import { useCallback, useEffect, useRef } from "react";
import { useEvents, useEventStatus } from "../../events";

const COALESCE_MS = 250;

/**
 * 服务的运行时事件：service.* 事件（subject 是服务名；service.phase_changed 带 {phase, previous}）一到就重读，不再只靠轮询；
 * 事件常常连发（一次重启好几个），`COALESCE_MS` 内的合并成一次。subject 给了只管这个服务。
 * 断线重连后再读一次：断线期间的事件可能超过后端的补发上限（1000 条）。轮询仍在，作为事件之外的兜底。
 */
export function useServiceEvents(reload: () => void, subject?: string): void {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const schedule = useCallback(() => {
    if (timer.current !== undefined) return;
    timer.current = setTimeout(() => {
      timer.current = undefined;
      reload();
    }, COALESCE_MS);
  }, [reload]);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEvents((e) => {
    if (e.kind.startsWith("service.") && (subject === undefined || e.subject === subject)) schedule();
  });
  const status = useEventStatus();
  const was = useRef(status);
  useEffect(() => {
    if (was.current === "reconnecting" && status === "live") schedule();
    was.current = status;
  }, [status, schedule]);
}
