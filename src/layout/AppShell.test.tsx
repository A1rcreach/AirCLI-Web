import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { createTestFactSource, verdict } from "../access/testing";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../testing/render-with-providers";
import { AppShell } from "./AppShell";
import { renderBackendText } from "../i18n/backend-text";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { StatusBar } from "./StatusBar";
import { Inspector } from "./Inspector";
import { ScrollRegion } from "./ScrollRegion";

describe("AppShell", () => {
  it("渲染外框各区域与地标，主区是独立滚动区", async () => {
    await renderWithProviders(
      <AppShell sidebar={<Sidebar />} topbar={<Topbar />} statusBar={<StatusBar />} inspector={<Inspector />} skipLabel="跳到主内容">
        <ScrollRegion label="内容">正文</ScrollRegion>
      </AppShell>,
      { route: "/services" },
    );
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "AirCreach" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "内容" })).toHaveAttribute("data-scroll-region");
    expect(screen.getByRole("link", { name: /服务/ })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "跳到主内容" })).toHaveAttribute("href", "#main");
  });

  it("无权导航项保持可见且可聚焦：渲染为 aria-disabled 非链接项，附带原因描述且不显示锁形图标", async () => {
    const accessSource = createTestFactSource({ ops: { "system.status": verdict(true), "identity.account.list": verdict(false, "read", "none", "admin-required") } });
    await renderWithProviders(<AppShell sidebar={<Sidebar />} topbar={<Topbar />} statusBar={<StatusBar />} skipLabel="跳">x</AppShell>, { accessSource });
    await waitFor(() => expect(screen.getByRole("link", { name: "身份和权限" })).toHaveAttribute("aria-disabled", "true"));
    const item = screen.getByRole("link", { name: "身份和权限" });
    expect(item).not.toHaveAttribute("href");
    expect(item).toHaveAttribute("tabindex", "0");
    expect(item).toHaveAccessibleDescription(renderBackendText("zh-CN", { key: "reason.admin-required" }));
    expect(document.querySelector("nav .lucide-lock")).toBeNull();
  });

  it("详情面板可通过顶栏开关", async () => {
    await renderWithProviders(<AppShell sidebar={<Sidebar />} topbar={<Topbar />} statusBar={<StatusBar />} inspector={<Inspector />} skipLabel="跳">x</AppShell>);
    expect(screen.queryByRole("region", { name: "详情" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /详情面板/ }));
    expect(screen.getByRole("region", { name: "详情" })).toBeInTheDocument();
  });
});
