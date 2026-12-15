import { createContext, useContext } from "react";
import type { EventStream } from "../control";

/** 运行时事件流经应用装配点注入（整个应用一条流）。 */
export const EventStreamContext = createContext<EventStream | null>(null);

export function useEventStream(): EventStream {
  const stream = useContext(EventStreamContext);
  if (!stream) throw new Error("缺少事件流（AppProviders 注入）");
  return stream;
}
