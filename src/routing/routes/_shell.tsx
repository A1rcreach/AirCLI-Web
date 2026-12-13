import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AppFrame } from "../../app/AppFrame";

/** 无路径布局：外框只渲染一次，业务路由都在主区里。 */
export const Route = createFileRoute("/_shell")({
  component: () => (
    <AppFrame>
      <Outlet />
    </AppFrame>
  ),
  notFoundComponent: () => null,
});
