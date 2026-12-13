import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import type { ReactElement } from "react";

/**
 * 测试用：内存 history 上的最小路由器，让 AppLink 等接口在组件测试里可用；测试代码不直接引用路由库。
 * 先等路由器加载完再交给 render，组件首帧就在路由里。
 */
export async function createTestRouterElement(ui: ReactElement, route = "/"): Promise<ReactElement> {
  const rootRoute = createRootRoute({ component: () => ui, notFoundComponent: () => null });
  const router = createRouter({ routeTree: rootRoute, history: createMemoryHistory({ initialEntries: [route] }) });
  await router.load();
  return <RouterProvider router={router as never} />;
}
