import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../testing/render-with-providers";
import { createTestSessionSource } from "./testing";
import { AccountMenu } from "./AccountMenu";

const replace = vi.fn();

describe("账号菜单", () => {
  it("展示个人设置、我的登录会话、性能与诊断入口，退出登录后整页回登录页", async () => {
    vi.stubGlobal("location", { ...window.location, replace });
    try {
      const session = createTestSessionSource();
      const logout = vi.spyOn(session, "logout");
      await renderWithProviders(<AccountMenu />, { sessionSource: session });
      await userEvent.click(await screen.findByRole("button", { name: "账号" }));
      expect(await screen.findByRole("menuitem", { name: "个人设置" })).toBeInTheDocument();
      expect(screen.getByRole("menuitem", { name: "我的登录会话" })).toBeInTheDocument();
      expect(screen.getByRole("menuitem", { name: "性能与诊断" })).toBeInTheDocument();
      await userEvent.click(screen.getByRole("menuitem", { name: "退出登录" }));
      await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
      expect(logout).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
