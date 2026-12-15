import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../testing/render-with-providers";
import { createTestSessionSource } from "./testing";
import { AccountMenu } from "./AccountMenu";

const hardNavigate = vi.hoisted(() => vi.fn());
vi.mock("../routing/hard-navigate", () => ({ hardNavigate }));

describe("账号菜单", () => {
  it("显示当前账号，退出登录后整页回登录页", async () => {
    const session = createTestSessionSource();
    const logout = vi.spyOn(session, "logout");
    await renderWithProviders(<AccountMenu />, { sessionSource: session });
    await userEvent.click(await screen.findByRole("button", { name: "账号" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "退出登录" }));
    await waitFor(() => expect(hardNavigate).toHaveBeenCalledWith("/login"));
    expect(logout).toHaveBeenCalledTimes(1);
  });
});
