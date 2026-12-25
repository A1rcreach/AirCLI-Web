import type { ControlEvent, EventStream, EventStreamStatus } from "../control";

/** 事件流替身：测试用 emit 推一个事件、setStatus 改连接状态；subscribers 是现在的订阅数（0 说明流是关着的）。 */
export function createTestEventStream(initial: EventStreamStatus = "live") {
  const listeners = new Set<(e: ControlEvent) => void>();
  const statusListeners = new Set<() => void>();
  let status = initial;
  let seq = 0;
  const stream = {
    get subscribers() {
      return listeners.size;
    },
    subscribe(listener: (e: ControlEvent) => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    status: () => status,
    error: () => null,
    onStatus(listener: () => void) {
      statusListeners.add(listener);
      return () => void statusListeners.delete(listener);
    },
    reconnect() {},
    emit(e: Partial<ControlEvent> & Pick<ControlEvent, "kind" | "subject">) {
      seq += 1;
      const full: ControlEvent = { seq, ts: 1_766_000_000 + seq, data: "", ...e };
      listeners.forEach((l) => l(full));
    },
    setStatus(next: EventStreamStatus) {
      status = next;
      statusListeners.forEach((l) => l());
    },
  };
  return stream satisfies EventStream & Record<string, unknown>;
}
