import { useEffect, useRef } from "react";
import { useCurrentRoute, useNavigation } from "../navigation";
import { safeRedirect } from "./redirect";
import { useSession } from "./session-context";
import { useClearSessionScopedState } from "./session-scope";

function isLoginPath(pathname: string): boolean {
  return pathname === "/login" || pathname.startsWith("/login/");
}

/** 外框里挂一次：会话失效时带着当前地址去登录页，登录后回来。 */
export function useSignedOutRedirect() {
  const session = useSession();
  const clearScoped = useClearSessionScopedState();
  const { navigate } = useNavigation();
  const { pathname, href } = useCurrentRoute();
  const routeRef = useRef({ pathname, href });

  useEffect(() => {
    routeRef.current = { pathname, href };
  });

  useEffect(
    () =>
      session.onSignedOut(() => {
        // 401 跳登录页是前端路由跳转，不会整页重载：等已登录壳层卸载后再清掉上一个账号的
        // 节点作用域、查询缓存、遥测与权限快照，避免仍挂载的查询观察者立刻把缓存重新填满。
        if (isLoginPath(routeRef.current.pathname)) {
          clearScoped();
          return;
        }
        const target = safeRedirect(routeRef.current.href);
        void navigate({ to: "/login", search: { redirect: target }, replace: true }).then(
          () => clearScoped(),
          () => clearScoped(),
        );
      }),
    [session, navigate, clearScoped],
  );
}
