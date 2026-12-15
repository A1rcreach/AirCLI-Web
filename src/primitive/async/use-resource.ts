import { useCallback, useEffect, useState } from "react";

/** 一次异步读取的状态。重新加载时保留上一次的数据（refreshing），界面不闪回骨架屏。 */
export type Resource<T> =
  | { status: "loading" }
  | { status: "ready"; data: T; refreshing: boolean }
  | { status: "error"; error: unknown; data?: T };

/** useResource 的返回：状态加重新读取 */
export type LiveResource<T> = Resource<T> & { reload: () => void };

/** 手上有的数据（加载中为 undefined；失败时是上一次成功的数据） */
export function dataOf<T>(r: Resource<T>): T | undefined {
  return r.status === "loading" ? undefined : r.data;
}

interface Settled<T> {
  /** 这次结果对应的依赖（含 reload 计数）；与当前依赖不同说明结果已过时、新请求在路上 */
  key: readonly unknown[];
  outcome: { ok: true; data: T } | { ok: false; error: unknown };
  /** 最近一次成功的数据（失败或刷新期间继续显示） */
  last?: T;
}

const sameKey = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

/**
 * 读取一份数据：依赖变化或 reload() 时重新读取，旧请求经 AbortSignal 取消、结果丢弃。
 * 只管“读”；写操作的结果由调用方决定是否 reload。状态由“最近一次落定的结果 + 它对应的依赖”推出，不在副作用里同步改状态。
 */
export function useResource<T>(load: (signal: AbortSignal) => Promise<T>, deps: readonly unknown[]): LiveResource<T> {
  const [tick, setTick] = useState(0);
  const [settled, setSettled] = useState<Settled<T> | null>(null);
  const key = [...deps, tick];
  useEffect(() => {
    const aborter = new AbortController();
    load(aborter.signal).then(
      (data) => {
        if (!aborter.signal.aborted) setSettled({ key, outcome: { ok: true, data }, last: data });
      },
      (error: unknown) => {
        if (!aborter.signal.aborted) setSettled((prev) => ({ key, outcome: { ok: false, error }, last: prev?.last }));
      },
    );
    return () => aborter.abort();
    // 依赖由调用方给出（同 useEffect 的约定），load 每次渲染都是新函数
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, key);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { ...derive(settled, key), reload };
}

function derive<T>(settled: Settled<T> | null, key: readonly unknown[]): Resource<T> {
  if (!settled) return { status: "loading" };
  if (sameKey(settled.key, key)) {
    return settled.outcome.ok ? { status: "ready", data: settled.outcome.data, refreshing: false } : { status: "error", error: settled.outcome.error, data: settled.last };
  }
  return settled.last !== undefined ? { status: "ready", data: settled.last, refreshing: true } : { status: "loading" };
}
