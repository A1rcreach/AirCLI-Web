import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useEventStream } from "./events-context";
import type { ControlEvent } from "../control";

/**
 * SSE → TanStack Query 精准失效桥接器：
 * 订阅 /api/events 推送，按事件主题精准失效对应域的查询缓存，避免页面盲目轮询。
 */
export function EventQueryBridge() {
  const stream = useEventStream();
  const qc = useQueryClient();

  useEffect(() => {
    if (!stream) return;
    return stream.subscribe((ev: ControlEvent) => {
      const kind = ev.kind;
      if (kind.startsWith("service.")) {
        void qc.invalidateQueries({ queryKey: ["host"] });
        void qc.invalidateQueries({ queryKey: ["hub", "overview"] });
      } else if (kind.startsWith("node.")) {
        void qc.invalidateQueries({ queryKey: ["hub", "nodes"] });
        void qc.invalidateQueries({ queryKey: ["hub", "overview"] });
      } else if (kind.startsWith("gateway.") || kind.startsWith("cert.")) {
        void qc.invalidateQueries({ queryKey: ["hub", "sites"] });
        void qc.invalidateQueries({ queryKey: ["hub", "certs"] });
        void qc.invalidateQueries({ queryKey: ["hub", "overview"] });
      } else if (kind.startsWith("jit.")) {
        void qc.invalidateQueries({ queryKey: ["hub", "jit"] });
      } else if (kind.startsWith("sso.")) {
        void qc.invalidateQueries({ queryKey: ["hub", "sso"] });
      } else if (kind.startsWith("identity.") || kind.startsWith("access.")) {
        void qc.invalidateQueries({ queryKey: ["hub", "identity"] });
      } else if (kind.startsWith("monitor.") || kind.startsWith("discovery.")) {
        void qc.invalidateQueries({ queryKey: ["host"] });
      }
    });
  }, [stream, qc]);

  return null;
}
