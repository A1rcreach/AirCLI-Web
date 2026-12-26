import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { renderRoute } from "../testing/render-with-providers";

describe("外壳内未匹配路由的 404", () => {
  it.each(["/no-such-page", "/governance/audit/bogus/1", "/governance/identity/credentials/bogus/x"])(
    "%s 渲染统一的页面不存在视图，而不是空白主区",
    async (route) => {
      await renderRoute(route);
      expect(await screen.findByText("地址不存在，或你没有权限打开它。")).toBeTruthy();
      expect(screen.getByRole("link", { name: "回到首页" }).getAttribute("href")).toBe("/overview");
      // 仍保留已登录外框（侧栏导航），不是脱离外壳的裸页
      expect(document.querySelector("[data-app-shell]")).not.toBeNull();
    },
  );
});
