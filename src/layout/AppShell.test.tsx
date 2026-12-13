import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../testing/render-with-providers";
import { AppShell } from "./AppShell";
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
    expect(screen.getByRole("navigation", { name: "aircreach" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "内容" })).toHaveAttribute("data-scroll-region");
    expect(screen.getByRole("link", { name: /服务/ })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "跳到主内容" })).toHaveAttribute("href", "#main");
  });

  it("没权限的导航项仍显示并说明原因", async () => {
    await renderWithProviders(<AppShell sidebar={<Sidebar />} topbar={<Topbar />} statusBar={<StatusBar />} skipLabel="跳">x</AppShell>);
    expect(screen.getByRole("link", { name: /身份和角色/ })).toHaveAccessibleDescription(/需要权限 identity\.account\.list/);
  });

  it("详情面板可通过顶栏开关", async () => {
    await renderWithProviders(<AppShell sidebar={<Sidebar />} topbar={<Topbar />} statusBar={<StatusBar />} inspector={<Inspector />} skipLabel="跳">x</AppShell>);
    expect(screen.queryByRole("region", { name: "详情" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /详情面板/ }));
    expect(screen.getByRole("region", { name: "详情" })).toBeInTheDocument();
  });
});
