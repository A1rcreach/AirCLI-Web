import type { ServicesSource, TerminalSession } from "../modules/services/source";

/**
 * 域数据源按需加载：装配点只保留一个惰性代理，真正的控制服务实现（及其依赖的 model / ext / panels 等）
 * 在第一次调用该域的方法时才通过动态 import 拉取。代理与真实实现同签名，调用方无感知。
 * 约定：被代理的数据源接口只包含「方法」，且除服务域 terminal 外全部返回 Promise。
 */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined;
  return () => (pending ??= load());
}

export function lazyAsyncSource<T extends object>(load: () => Promise<T>): T {
  const get = once(load);
  return new Proxy(Object.create(null) as T, {
    get(_target, prop) {
      // 不能被当成 thenable，否则 Promise.resolve(source) 会误触发加载
      if (typeof prop === "symbol" || prop === "then") return undefined;
      return (...args: unknown[]) =>
        get().then((impl) => {
          const method = (impl as Record<string, unknown>)[prop];
          if (typeof method !== "function") throw new Error("数据源没有方法 " + prop);
          return (method as (...a: unknown[]) => unknown).apply(impl, args);
        });
    },
  });
}

/**
 * 服务域代理：terminal 同步返回会话句柄，因此单独做成「先返回转发句柄、实现加载完成后接上真实会话」。
 * 加载完成前的输入与尺寸调整按序缓存；close 立即生效且不会再打开会话。实现加载失败按连接异常（1006）结束。
 */
export function lazyServicesSource(load: () => Promise<ServicesSource>): ServicesSource {
  const get = once(load);
  const base = lazyAsyncSource(get);
  const terminal: ServicesSource["terminal"] = (params, events) => {
    let real: TerminalSession | null = null;
    let closed = false;
    const queued: ((s: TerminalSession) => void)[] = [];
    const forward = (op: (s: TerminalSession) => void) => {
      if (closed) return;
      if (real) op(real);
      else queued.push(op);
    };
    void get().then(
      (impl) => {
        if (closed) return;
        real = impl.terminal(params, events);
        for (const op of queued.splice(0)) op(real);
      },
      () => {
        if (!closed) events.onEnd({ kind: "closed", code: 1006, reason: null });
      },
    );
    return {
      write: (text) => forward((s) => s.write(text)),
      resize: (rows, cols) => forward((s) => s.resize(rows, cols)),
      close: () => {
        closed = true;
        queued.length = 0;
        real?.close();
      },
    };
  };
  return new Proxy(base, {
    get(target, prop, receiver) {
      if (prop === "terminal") return terminal;
      return Reflect.get(target, prop, receiver);
    },
  });
}
