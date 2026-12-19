import { createRouter, RouterProvider } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { withDevRoutes } from "./dev-routes";
import { BrandLoader } from "../primitive/loading";
import { RouteErrorBoundary } from "./error-boundary";

/** 浏览器 history，base 固定为 "/"；按滚动区恢复位置（带 data-scroll-restoration-id 的 ScrollRegion）。 */
export const router = createRouter({
  routeTree: import.meta.env.DEV ? withDevRoutes(routeTree) : routeTree,
  scrollRestoration: true,
  defaultPreload: "intent",
  scrollToTopSelectors: ["#main-scroll"],
  defaultErrorComponent: RouteErrorBoundary,
  defaultPendingComponent: () => (
    <div className="grid min-h-72 place-items-center">
      <BrandLoader context="route-unknown" size="stage" delayMs={150} />
    </div>
  ),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

/** 只在 main.tsx 用。 */
export function RouterHost() {
  return <RouterProvider router={router} />;
}
