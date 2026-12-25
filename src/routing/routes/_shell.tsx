import { createFileRoute, Outlet } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { AppFrame } from "../../app/AppFrame";
import { NotFoundPage } from "../../app/NotFoundPage";
import { AuthenticatedProviders } from "../../app/AuthenticatedProviders";
import { SharedLayoutGroup } from "../../primitive/shared-element";

/** 已登录外框：鉴权同步边界、外框与跨页共享元素布局组只渲染一次。 */
function ShellFrame({ children }: { children: ReactNode }) {
  return (
    <AuthenticatedProviders>
      <SharedLayoutGroup id="shell">
        <AppFrame>{children}</AppFrame>
      </SharedLayoutGroup>
    </AuthenticatedProviders>
  );
}

/** 无路径已登录布局：业务路由都在主区里；外壳内未匹配的子路径或子路由抛出的 notFound 在主区渲染统一的页面不存在视图。 */
export const Route = createFileRoute("/_shell")({
  component: () => (
    <ShellFrame>
      <Outlet />
    </ShellFrame>
  ),
  notFoundComponent: () => (
    <ShellFrame>
      <NotFoundPage />
    </ShellFrame>
  ),
});
