import { createRoute, lazyRouteComponent } from "@tanstack/react-router";
import type { AnyRoute } from "@tanstack/react-router";
import { Route as ShellRoute } from "./routes/_shell";
import type { routeTree } from "./routeTree.gen";

/**
 * 挂载只在开发模式存在的路由（设计样张）。调用方用 import.meta.env.DEV 守住，生产构建里整个模块被摇掉，
 * 路由和页面代码都不进生产包（scripts/check-dist.mjs 在 npm run build 末尾检查）。
 */
export function withDevRoutes(tree: typeof routeTree): typeof routeTree {
  const showcaseRoute = createRoute({
    getParentRoute: () => ShellRoute,
    path: "/showcase",
    component: lazyRouteComponent(() => import("../modules/showcase/ShowcasePage"), "ShowcasePage"),
  });
  const children = ShellRoute.children as Record<string, AnyRoute> | AnyRoute[] | undefined;
  const list = Array.isArray(children) ? children : Object.values(children ?? {});
  ShellRoute.addChildren([...list, showcaseRoute]);
  return tree;
}
