import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { AppProviders } from "../app/AppProviders";
import { createTestRouterElement } from "../routing/testing";

/** 组件测试统一入口：与线上相同的 Provider 组合，固定中文与深色；路由用内存 history（经 src/routing/testing）。 */
export async function renderWithProviders(ui: ReactElement, { route = "/" }: { route?: string } = {}) {
  const routed = await createTestRouterElement(ui, route);
  return render(
    <AppProviders theme="dark" locale="zh-CN">
      {routed}
    </AppProviders>,
  );
}
