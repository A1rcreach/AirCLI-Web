import type { ServicesSource, TerminalSession } from "../modules/services/source";

/**
 * 强类型异步数据源契约：编译期强制被代理接口的所有成员均为返回 Promise 的方法，
 * 完整保留原始参数与返回值类型，杜绝非异步属性误入惰性代理。
 */
export type AsyncSourceContract<T extends object> = {
  readonly [K in keyof T]: T[K] extends (...args: infer A) => Promise<infer R>
    ? (...args: A) => Promise<R>
    : never;
};

type AsyncServicesSource = Omit<ServicesSource, "terminal">;

// 编译期断言：ServicesSource 除 terminal 外全部为异步方法
type AssertAsyncContract<T extends AsyncSourceContract<T>> = T;
type _ServicesContractCheck = AssertAsyncContract<AsyncServicesSource>;

function once<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined;
  return () => (pending ??= load());
}

/**
 * 通过 Reflect.get + Reflect.apply 在运行时分发方法调用，
 * 彻底消除 Record<string, unknown> 与 as unknown as 强转。
 */
function invokeResolvedMethod<T extends object>(
  impl: T,
  prop: string,
  args: readonly unknown[],
): unknown {
  const candidate: unknown = Reflect.get(impl, prop, impl);
  if (typeof candidate !== "function") {
    throw new Error("数据源没有方法 " + prop);
  }
  return Reflect.apply(candidate, impl, args);
}

function createTypedLazyProxy<T extends object>(
  dispatch: (prop: string, args: readonly unknown[]) => unknown,
  syncOverrides?: Partial<T>,
): T {
  const target: object = Object.create(null);
  return new Proxy(target, {
    get(_target, prop) {
      // 不能被当成 thenable，否则 Promise.resolve(source) 会误触发加载
      if (typeof prop === "symbol" || prop === "then") return undefined;
      if (syncOverrides && Object.prototype.hasOwnProperty.call(syncOverrides, prop)) {
        return Reflect.get(syncOverrides, prop, syncOverrides);
      }
      return (...args: readonly unknown[]) => dispatch(prop, args);
    },
  }) as T;
}

/**
 * 域数据源按需加载：装配点只保留一个惰性代理，真正的控制服务实现（及其依赖的 model / ext / panels 等）
 * 在第一次调用该域的方法时才通过动态 import 拉取。代理与真实实现同签名，调用方无感知。
 */
export function lazyAsyncSource<T extends AsyncSourceContract<T>>(load: () => Promise<T>): T {
  const get = once(load);
  return createTypedLazyProxy<T>((prop, args) =>
    get().then((impl) => invokeResolvedMethod(impl, prop, args)),
  );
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
export function lazyHostSource<T extends AsyncSourceContract<T>>(
  getNodeId: () => string | null,
  loadFactory: () => Promise<(nodeId: string | null) => T>,
): T {
  const resolveImpl = makeNodeImplResolver(loadFactory);
  return createTypedLazyProxy<T>((prop, args) => {
    const pinnedNodeId = getNodeId();
    return resolveImpl(pinnedNodeId).then((impl) => invokeResolvedMethod(impl, prop, args));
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
  // 保持编译期契约校验生效
  type _Check = _ServicesContractCheck;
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
  return createTypedLazyProxy<ServicesSource>(
    (prop, args) => {
      const pinnedNodeId = getNodeId();
      return resolveImpl(pinnedNodeId).then((impl) => invokeResolvedMethod(impl, prop, args));
    },
    { terminal } satisfies Pick<ServicesSource, "terminal"> & Partial<_Check>,
  );
}
