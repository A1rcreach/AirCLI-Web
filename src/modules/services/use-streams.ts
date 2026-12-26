import { useCallback, useEffect, useRef, useState } from "react";
import { useNodeScope } from "../../node-scope";
import { LOCAL_HOST_ID } from "../../primitive/local-host";
import { LOG_FOLLOW_MS, STATS_POLL_MS, STATS_WINDOW_MS, type TimedSample } from "./model";
import type { LogLine, LogQuery, ServicesSource } from "./source";

/** 跟随时内存里最多留的日志行：更早的丢掉（要看更早的换时间范围重读） */
export const LOG_BUFFER = 5000;

interface StatsState {
  key: string;
  samples: TimedSample[];
  error: unknown;
}

/**
 * 资源采样：每 STATS_POLL_MS 读一次 service.stats，最近 STATS_WINDOW_MS 的样本只留在内存（不落盘、离开页面即丢）。
 * key 纳入当前 nodeId，切换节点立即取消旧节点轮询并清空缓冲；enabled 为 false 时不发请求；窗口不可见时跳过这一拍。
 */
export function useStatsStream(source: ServicesSource, name: string, enabled: boolean): { samples: readonly TimedSample[]; error: unknown } {
  const { nodeId } = useNodeScope();
  const key = `${nodeId ?? LOCAL_HOST_ID}|${name}`;
  const [state, setState] = useState<StatsState>({ key: "", samples: [], error: null });
  useEffect(() => {
    if (!enabled) return;
    const aborter = new AbortController();
    let busy = false;
    const pull = () => {
      if (busy || document.hidden) return;
      busy = true;
      source.stats(name, aborter.signal).then(
        (sample) => {
          busy = false;
          if (aborter.signal.aborted) return;
          const now = Date.now();
          setState((prev) => ({
            key,
            error: null,
            samples: [...(prev.key === key ? prev.samples : []), { sample, receivedAt: now }].filter((s) => now - s.receivedAt <= STATS_WINDOW_MS),
          }));
        },
        (error: unknown) => {
          busy = false;
          if (!aborter.signal.aborted) setState((prev) => ({ key, samples: prev.key === key ? prev.samples : [], error }));
        },
      );
    };
    pull();
    const id = setInterval(pull, STATS_POLL_MS);
    return () => {
      aborter.abort();
      clearInterval(id);
    };
  }, [source, name, key, enabled]);
  return state.key === key ? state : { samples: [], error: null };
}

interface LogState {
  key: string;
  lines: LogLine[];
  cursor: string;
  cut: boolean;
  error: unknown;
  /** 跟随读到的新行累计（滚动不在底部时提示“N 条新”） */
  arrived: number;
  done: boolean;
}

/**
 * 日志：先按 query 读一页（最后 tail 行，或 since 之后），之后 follow 时每 LOG_FOLLOW_MS 带游标读新行接在后面。
 * key 纳入当前 nodeId，切换节点立即取消旧节点订阅、作废旧游标并清空日志缓冲；内存里最多留 LOG_BUFFER 行。
 */
export function useLogStream(source: ServicesSource, name: string, query: LogQuery, follow: boolean) {
  const { nodeId } = useNodeScope();
  const key = `${nodeId ?? LOCAL_HOST_ID}|${name}|${query.since ? "since:" + query.since : "tail:" + (query.tail ?? 0)}`;
  const [tick, setTick] = useState(0);
  const [state, setState] = useState<LogState>({ key: "", lines: [], cursor: "", cut: false, error: null, arrived: 0, done: false });
  const cursor = useRef<{ key: string; value: string }>({ key: "", value: "" });
  const q = useRef(query);
  useEffect(() => {
    q.current = query;
  });

  useEffect(() => {
    const aborter = new AbortController();
    source.logs(name, q.current, aborter.signal).then(
      (chunk) => {
        if (aborter.signal.aborted) return;
        cursor.current = { key, value: chunk.cursor };
        setState({ key, lines: chunk.lines.slice(-LOG_BUFFER), cursor: chunk.cursor, cut: chunk.cut, error: null, arrived: 0, done: true });
      },
      (error: unknown) => {
        if (!aborter.signal.aborted) setState({ key, lines: [], cursor: "", cut: false, error, arrived: 0, done: true });
      },
    );
    return () => aborter.abort();
  }, [source, name, key, tick]);

  const ready = state.key === key && state.done;
  useEffect(() => {
    if (!follow || !ready) return;
    const aborter = new AbortController();
    let busy = false;
    const id = setInterval(() => {
      const from = cursor.current;
      if (busy || document.hidden || from.key !== key || !from.value) return;
      busy = true;
      source.logs(name, { cursor: from.value }, aborter.signal).then(
        (chunk) => {
          busy = false;
          if (aborter.signal.aborted || cursor.current.key !== key) return;
          cursor.current = { key, value: chunk.cursor || from.value };
          if (chunk.lines.length === 0) return;
          setState((prev) => (prev.key !== key ? prev : { ...prev, lines: [...prev.lines, ...chunk.lines].slice(-LOG_BUFFER), cursor: cursor.current.value, cut: prev.cut || chunk.cut, error: null, arrived: prev.arrived + chunk.lines.length }));
        },
        (error: unknown) => {
          busy = false;
          if (!aborter.signal.aborted) setState((prev) => (prev.key !== key ? prev : { ...prev, error }));
        },
      );
    }, LOG_FOLLOW_MS);
    return () => {
      aborter.abort();
      clearInterval(id);
    };
  }, [source, name, key, follow, ready]);

  const reload = useCallback(() => setTick((n) => n + 1), []);
  const current = state.key === key ? state : null;
  return {
    loading: !current?.done,
    lines: current?.lines ?? [],
    cut: current?.cut ?? false,
    error: current?.error ?? null,
    arrived: current?.arrived ?? 0,
    reload,
  };
}
