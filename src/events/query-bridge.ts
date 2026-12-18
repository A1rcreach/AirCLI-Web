import { useEffect, useRef } from "react";
import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useEventStream } from "./events-context";
import { useEventStatus } from "./hooks";
import type { ControlEvent } from "../control";

const COALESCE_MS = 250;

/**
 * 全站唯一 SSE → TanStack Query 精准失效桥接器：
 * 1. 按域做 250ms 防抖合并，避免高频连发事件（如服务重启周期）引起请求风暴；
 * 2. 支持按 subject 精准失效（例如 service.* 事件只失效列表与对应服务详情，不干扰其他服务详情）；
 * 3. 监听 SSE 重连（reconnecting → live）时自动补偿刷新所有活跃查询。
 */
export function EventQueryBridge() {
  const stream = useEventStream();
  const status = useEventStatus();
  const qc = useQueryClient();
  const prevStatus = useRef(status);

  useEffect(() => {
    if (!stream) return;
    const pending = new Map<string, { queryKey: QueryKey; timer: ReturnType<typeof setTimeout> }>();

    const schedule = (bucket: string, queryKey: QueryKey, predicate?: (q: { queryKey: readonly unknown[] }) => boolean) => {
      if (pending.has(bucket)) return;
      const timer = setTimeout(() => {
        pending.delete(bucket);
        void qc.invalidateQueries({ queryKey, predicate });
      }, COALESCE_MS);
      pending.set(bucket, { queryKey, timer });
    };

    const unsub = stream.subscribe((ev: ControlEvent) => {
      const { kind, subject } = ev;
      if (kind.startsWith("service.")) {
        schedule("services:list", ["host"], (q) => q.queryKey[2] === "services" && q.queryKey[3] !== "detail");
        if (subject) {
          schedule(
            `services:detail:${subject}`,
            ["host"],
            (q) => q.queryKey[2] === "services" && q.queryKey[3] === "detail" && q.queryKey[4] === subject,
          );
        }
        schedule("overview", ["hub", "overview"]);
      } else if (kind.startsWith("node.")) {
        schedule("nodes", ["hub", "nodes"]);
        schedule("overview", ["hub", "overview"]);
      } else if (kind.startsWith("gateway.") || kind.startsWith("cert.")) {
        schedule("sites", ["hub", "sites"]);
        schedule("certs", ["hub", "certs"]);
        schedule("overview", ["hub", "overview"]);
      } else if (kind.startsWith("monitor.") || kind.startsWith("discovery.")) {
        schedule("discovery", ["host"]);
        schedule("overview", ["hub", "overview"]);
      } else if (kind.startsWith("runtime.")) {
        schedule("runtimes", ["host"]);
      } else if (kind.startsWith("jit.")) {
        schedule("jit", ["hub", "jit"]);
      } else if (kind.startsWith("sso.")) {
        schedule("sso", ["hub", "sso"]);
      } else if (kind.startsWith("identity.") || kind.startsWith("access.")) {
        schedule("identity", ["hub", "identity"]);
      } else if (kind.startsWith("audit.")) {
        schedule("audit", ["hub", "audit"]);
      } else if (kind.startsWith("system.")) {
        schedule("system", ["hub", "system"]);
        schedule("overview", ["hub", "overview"]);
      }
    });

    return () => {
      unsub();
      for (const entry of pending.values()) clearTimeout(entry.timer);
      pending.clear();
    };
  }, [stream, qc]);

  useEffect(() => {
    if (prevStatus.current === "reconnecting" && status === "live") {
      void qc.invalidateQueries({ refetchType: "active" });
    }
    prevStatus.current = status;
  }, [status, qc]);

  return null;
}
