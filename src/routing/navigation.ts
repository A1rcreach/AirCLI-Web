import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useCallback } from "react";
import { toRouterPath, type RouteParams, type RoutePath, type RouteSearch } from "./paths";

export interface NavigateTarget {
  to: RoutePath;
  params?: RouteParams;
  search?: RouteSearch;
  replace?: boolean;
}

/** 编程式导航：navigate、navigatePath（动态已编码路径）与 back。 */
export function useNavigation() {
  const navigate = useNavigate();
  const router = useRouter();
  const go = useCallback(
    ({ to, params, search, replace }: NavigateTarget) => navigate({ to: toRouterPath(to), params: params as never, search: search as never, replace }),
    [navigate],
  );
  const goPath = useCallback(
    (path: string, replace = false) => router.navigate({ to: path as never, replace }),
    [router],
  );
  const back = useCallback(() => router.history.back(), [router]);
  return { navigate: go, navigatePath: goPath, back };
}

/** 路由代码 chunk 预取原语：封装 TanStack Router preloadRoute，供意图预取 Hook 调用。 */
export function useRoutePreload() {
  const router = useRouter();
  return useCallback(
    ({ to, params, search }: Omit<NavigateTarget, "replace">) =>
      router
        .preloadRoute({ to: toRouterPath(to), params: params as never, search: search as never })
        .then(() => undefined)
        .catch(() => undefined),
    [router],
  );
}

/**
 * 当前与 <Outlet /> 同帧提交的路径；href 含查询串与锚点（登录后回跳用）。
 * 优先取当前已渲染 matches 的末级 pathname，确保外框（侧栏 / 顶栏 / StageView）与 <Outlet /> 在同一帧原子切换，
 * 既不因 s.location 抢跑导致新侧栏挤压旧页面，也不因 resolvedLocation 滞后一拍导致目标页二次挂载。
 */
export function useCurrentRoute(): { pathname: string; href: string } {
  const pathname = useRouterState({
    select: (s) => s.matches[s.matches.length - 1]?.pathname ?? s.location.pathname,
  });
  const href = useRouterState({ select: (s) => s.location.href });
  return { pathname, href };
}

/** 当前路径是否落在 path 上（默认前缀匹配）。 */
export function useIsActive(path: RoutePath, { exact = false }: { exact?: boolean } = {}): boolean {
  const { pathname } = useCurrentRoute();
  return isPathActive(pathname, path, exact);
}

export function isPathActive(pathname: string, path: string, exact: boolean): boolean {
  if (exact) return pathname === path;
  return pathname === path || pathname.startsWith(path + "/");
}
