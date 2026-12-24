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

function makeNodeImplResolver<T>(
  loadFactory: () => Promise<(nodeId: string | null) => T>,
): (pinnedNodeId: string | null) => Promise<T> {
  const getFactory = once(loadFactory);
  const byNode = new Map<string, T>();
  return (pinnedNodeId) =>
    getFactory().then((factory) => {
      const key = pinnedNodeId ?? "";
      let impl = byNode.get(key);
      if (!impl) {
        impl = factory(pinnedNodeId);
        byNode.set(key, impl);
      }
      return impl;
    });
}

/**
 * 宿主机域按需代理：在方法被调用的同步时刻立即锁定当前 nodeId，再异步加载实现并按节点复用绑定实例。
 * 即使动态 import 或请求链路期间全局 nodeScope 切到别的节点，该次调用始终命中发起时刻锁定的节点。
 */
export function lazyHostSource<T extends object>(
  getNodeId: () => string | null,
  loadFactory: () => Promise<(nodeId: string | null) => T>,
): T {
  const resolveImpl = makeNodeImplResolver(loadFactory);
  return new Proxy(Object.create(null) as T, {
    get(_target, prop) {
      if (typeof prop === "symbol" || prop === "then") return undefined;
      return (...args: unknown[]) => {
        const pinnedNodeId = getNodeId();
        return resolveImpl(pinnedNodeId).then((impl) => {
          const method = (impl as Record<string, unknown>)[prop];
          if (typeof method !== "function") throw new Error("数据源没有方法 " + prop);
          return (method as (...a: unknown[]) => unknown).apply(impl, args);
        });
      };
    },
  });
}

/**
 * 服务域宿主机代理：同步锁定发起时刻的 nodeId；terminal 同步返回转发句柄，实现加载完成后接上同一节点的真实会话。
 * 加载完成前的输入与尺寸调整按序缓存；close 立即生效且不会再打开会话，实现尚未接上时 close 以客户端关闭（1000）结束。实现加载失败按连接异常（1006）结束。
 */
export function lazyServicesSource(
  getNodeId: () => string | null,
  loadFactory: () => Promise<(nodeId: string | null) => ServicesSource>,
): ServicesSource {
  const resolveImpl = makeNodeImplResolver(loadFactory);
  const terminal: ServicesSource["terminal"] = (params, events) => {
    const pinnedNodeId = getNodeId();
    let real: TerminalSession | null = null;
    let closed = false;
    const queued: ((s: TerminalSession) => void)[] = [];
    const forward = (op: (s: TerminalSession) => void) => {
      if (closed) return;
      if (real) op(real);
      else queued.push(op);
    };
    void resolveImpl(pinnedNodeId).then(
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
        if (closed) return;
        closed = true;
        queued.length = 0;
        // 真实会话已接上时由它的关闭回调结束；尚未接上（实现仍在加载）时直接以客户端关闭结束，调用方不会停在连接中
        if (real) real.close();
        else events.onEnd({ kind: "closed", code: 1000, reason: null });
      },
    };
  };
  return new Proxy(Object.create(null) as ServicesSource, {
    get(_target, prop) {
      if (typeof prop === "symbol" || prop === "then") return undefined;
      if (prop === "terminal") return terminal;
      return (...args: unknown[]) => {
        const pinnedNodeId = getNodeId();
        return resolveImpl(pinnedNodeId).then((impl) => {
          const method = (impl as unknown as Record<string, unknown>)[prop];
          if (typeof method !== "function") throw new Error("数据源没有方法 " + prop);
          return (method as (...a: unknown[]) => unknown).apply(impl, args);
        });
      };
    },
  });
}
