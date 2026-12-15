import { useEffect, useRef, useSyncExternalStore } from "react";
import type { ControlEvent, EventStreamStatus } from "../control";
import { useEventStream } from "./events-context";

/** 订阅运行时事件：组件挂着就订阅（第一个订阅者让整个应用打开事件流，最后一个走了流就关）；onEvent 每次渲染可以是新函数。 */
export function useEvents(onEvent: (event: ControlEvent) => void): void {
  const stream = useEventStream();
  const latest = useRef(onEvent);
  useEffect(() => {
    latest.current = onEvent;
  });
  useEffect(() => stream.subscribe((e) => latest.current(e)), [stream]);
}

/** 事件流的连接状态 */
export function useEventStatus(): EventStreamStatus {
  const stream = useEventStream();
  return useSyncExternalStore(stream.onStatus, stream.status);
}
