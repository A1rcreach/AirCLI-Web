import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { RouteErrorBoundary } from "./error-boundary";
import { routeTree } from "./routeTree.gen";

/**
 * 测试用：内存 history 上的最小路由器，让 AppLink 等接口在组件测试里可用；测试代码不直接引用路由库。
 * 先等路由器加载完再交给 render，组件首帧就在路由里。错误边界与线上相同。
 */
export async function createTestRouterElement(ui: ReactElement, route = "/"): Promise<ReactElement> {
  const rootRoute = createRootRoute({ component: () => ui, notFoundComponent: () => null });
  const router = createRouter({ routeTree: rootRoute, history: createMemoryHistory({ initialEntries: [route] }), defaultErrorComponent: RouteErrorBoundary });
  await router.load();
  return <RouterProvider router={router as never} />;
}

/** 测试用：整棵真实路由树（含外框、搜索参数校验、子路由），内存 history 停在 route。页面级集成测试用。 */
export async function createTestAppElement(route: string): Promise<ReactElement> {
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [route] }), defaultErrorComponent: RouteErrorBoundary });
  await router.load();
  return <RouterProvider router={router as never} />;
}

/** 测试用：含 /overview 与 /login 的内存路由器，供鉴权跳转回归测试直接观测 history.location。 */
export async function createAuthRedirectTestRouter(
  initialEntry: string,
  wrap: (outlet: ReactElement) => ReactElement,
  overviewNode: ReactElement,
  validateLoginSearch: (raw: Record<string, unknown>) => { redirect?: string },
) {
  const history = createMemoryHistory({ initialEntries: [initialEntry] });
  const rootRoute = createRootRoute({ component: () => wrap(<Outlet />) });
  const overviewRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/overview",
    component: () => overviewNode,
  });
  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/login",
    validateSearch: validateLoginSearch,
    component: () => <div data-testid="login">login</div>,
  });
  const router = createRouter({ routeTree: rootRoute.addChildren([overviewRoute, loginRoute]), history });
  await router.load();
  return {
    element: <RouterProvider router={router as never} />,
    history,
    navigateTo: (path: string) => router.navigate({ to: path as never }),
  };
}
