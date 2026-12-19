import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AppFrame } from "../../app/AppFrame";
import { AuthenticatedProviders } from "../../app/AuthenticatedProviders";
import { SharedLayoutGroup } from "../../primitive/shared-element";

/** 无路径已登录布局：鉴权同步边界、外框与跨页共享元素布局组只渲染一次，业务路由都在主区里。 */
export const Route = createFileRoute("/_shell")({
  component: () => (
    <AuthenticatedProviders>
      <SharedLayoutGroup id="shell">
        <AppFrame>
          <Outlet />
        </AppFrame>
      </SharedLayoutGroup>
    </AuthenticatedProviders>
  ),
  notFoundComponent: () => null,
});
