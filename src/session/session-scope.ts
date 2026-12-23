import { createContext, useContext } from "react";

/** 登出或会话失效（401）时要一起清掉的、按登录账号隔离的前端状态。 */
export interface SessionScopedState {
  /** 全局目标节点作用域（含 sessionStorage 里记住的 Spoke 选择） */
  nodeScope: { reset(): void };
  /** TanStack Query 缓存 */
  queryClient: { clear(): void };
  /** 宿主机实时遥测的内存快照与序列 */
  telemetry: { clear(): void };
  /** 权限快照与资源级裁决缓存 */
  access: { reset(): void };
}

/**
 * 统一清空按账号隔离的状态：节点作用域、查询缓存、遥测快照、权限快照。
 * 只依赖各仓库的结构化接口，不引入模块间的反向依赖。
 */
export function clearSessionScopedState(state: SessionScopedState): void {
  state.nodeScope.reset();
  state.queryClient.clear();
  state.telemetry.clear();
  state.access.reset();
}

/** 由应用装配点（AppProviders）提供绑定好当前仓库的清理函数。 */
export const SessionScopeClearContext = createContext<(() => void) | null>(null);

export function useClearSessionScopedState(): () => void {
  const clear = useContext(SessionScopeClearContext);
  if (!clear) throw new Error("缺少会话状态清理函数（AppProviders 注入）");
  return clear;
}
