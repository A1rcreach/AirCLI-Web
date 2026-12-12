import { createHashRouter, Navigate, type RouteObject } from "react-router";
import { MODULES } from "../modules/registry";
import { PlannedPage } from "../modules/PlannedPage";
import { lazy, Suspense } from "react";
import { AppFrame } from "./AppFrame";
import { NotFoundPage } from "./NotFoundPage";

// 设计样张按需加载，不进主包
const ShowcasePage = lazy(() => import("../modules/showcase/ShowcasePage").then((m) => ({ default: m.ShowcasePage })));

/**
 * hash 路由：产物嵌进 Go 二进制、挂在任意前缀下都不需要服务端回退规则。
 * 业务模块目前都是 PlannedPage 占位，实现时把 element 换成模块自己的页面（可 lazy 加载）。
 */
export const routes: RouteObject[] = [
  {
    path: "/",
    element: <AppFrame />,
    children: [
      { index: true, element: <Navigate to="/overview" replace /> },
      ...MODULES.filter((m) => m.id !== "showcase").map((m) => ({ path: m.path.slice(1) + "/*", element: <PlannedPage module={m} /> })),
      { path: "showcase", element: (
          <Suspense fallback={null}>
            <ShowcasePage />
          </Suspense>
        ) },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];

export function createAppRouter() {
  return createHashRouter(routes);
}
