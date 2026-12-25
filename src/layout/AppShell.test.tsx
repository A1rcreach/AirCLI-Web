import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { Activity, Container, Cpu, Globe, Info, ScanSearch, ShieldCheck, TerminalSquare } from "lucide-react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../testing/render-with-providers";
import { AppShell } from "./AppShell";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { StatusBar } from "./StatusBar";
import { Inspector } from "./Inspector";
import { ScrollRegion } from "./ScrollRegion";
import type { GlobalNavItem, NavSection } from "./nav-types";

const GLOBAL_NAV_SAMPLE: GlobalNavItem[] = [
  { id: "overview", path: "/overview", title: "首页", active: true },
  { id: "dashboard", path: "/dashboard", title: "大盘", active: false },
  { id: "governance", path: "/governance/enroll", title: "平台治理", active: false },
];

const HOST_NAV_SAMPLE: NavSection[] = [
  {
    id: "overview",
    items: [
      { id: "overview", path: "/hosts/$hostId", params: { hostId: "tokyo-1" }, exact: true, title: "概览与遥测", icon: Activity, active: false },
    ],
  },
  {
    id: "services",
    title: "服务",
    items: [
      { id: "services", path: "/hosts/$hostId/services", params: { hostId: "tokyo-1" }, title: "服务清单", icon: TerminalSquare, active: true },
      { id: "discovery", path: "/hosts/$hostId/discovery", params: { hostId: "tokyo-1" }, title: "主机发现", icon: ScanSearch, active: false },
    ],
  },
  {
    id: "gateway",
    title: "站点与网关",
    items: [
      { id: "sites", path: "/hosts/$hostId/sites", params: { hostId: "tokyo-1" }, title: "站点路由", icon: Globe, active: false },
      { id: "certificates", path: "/hosts/$hostId/certificates", params: { hostId: "tokyo-1" }, title: "TLS 证书", icon: ShieldCheck, active: false },
    ],
  },
  {
    id: "runtimes",
    title: "运行时",
    items: [
      { id: "systemd", path: "/hosts/$hostId/runtimes/systemd", params: { hostId: "tokyo-1" }, title: "systemd", icon: Cpu, active: false },
      { id: "docker", path: "/hosts/$hostId/runtimes/docker", params: { hostId: "tokyo-1" }, title: "Docker", icon: Container, active: false },
    ],
  },
  {
    id: "system",
    title: "系统与维护",
    items: [
      { id: "system", path: "/hosts/$hostId/system", params: { hostId: "tokyo-1" }, title: "系统信息", icon: Info, active: false, disabledReason: "需要管理员权限" },
    ],
  },
];

describe("AppShell 双态作用域导航壳", () => {
  it("全局态不渲染左侧边栏，顶栏展示 3 项极简入口并把全部宽度留给主区", async () => {
    const { container } = await renderWithProviders(
      <AppShell
        scope="global"
        topbar={<Topbar scope="global" globalNav={GLOBAL_NAV_SAMPLE} />}
        statusBar={<StatusBar />}
        inspector={<Inspector />}
        skipLabel="跳到主内容"
      >
        <ScrollRegion label="内容">全局态势</ScrollRegion>
      </AppShell>,
      { route: "/overview" },
    );
    const shell = container.querySelector("[data-app-shell]");
    expect(shell).toHaveAttribute("data-scope", "global");
    expect(shell).toHaveAttribute("data-sidebar", "none");
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "首页" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "大盘" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "平台治理" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "跳到主内容" })).toHaveAttribute("href", "#main");
  });

  it("单机态渲染单层静态分组侧栏，无权项保持可见且可聚焦", async () => {
    const { container } = await renderWithProviders(
      <AppShell
        scope="host"
        sidebar={<Sidebar sections={HOST_NAV_SAMPLE} drawerScopeLabel="tokyo-1" ariaLabel="tokyo-1" />}
        topbar={<Topbar scope="host" hostId="tokyo-1" hasSidebar />}
        statusBar={<StatusBar />}
        inspector={<Inspector />}
        skipLabel="跳到主内容"
      >
        <ScrollRegion label="内容">正文</ScrollRegion>
      </AppShell>,
      { route: "/hosts/tokyo-1/services" },
    );
    expect(container.querySelector("[data-app-shell]")).toHaveAttribute("data-scope", "host");
    expect(screen.getByRole("navigation", { name: "tokyo-1" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "服务" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "站点与网关" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "运行时" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "服务清单" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "主机发现" })).toBeInTheDocument();
    const disabledItem = screen.getByRole("link", { name: "系统信息" });
    expect(disabledItem).toHaveAttribute("aria-disabled", "true");
    expect(disabledItem).not.toHaveAttribute("href");
    expect(disabledItem).toHaveAttribute("tabindex", "0");
    expect(disabledItem).toHaveAccessibleDescription("需要管理员权限");
    expect(document.querySelector("nav .lucide-lock")).toBeNull();
  });

  it("详情面板可通过顶栏开关", async () => {
    await renderWithProviders(
      <AppShell scope="global" topbar={<Topbar scope="global" />} statusBar={<StatusBar />} inspector={<Inspector />} skipLabel="跳">
        x
      </AppShell>,
    );
    expect(screen.queryByRole("region", { name: "详情" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /详情面板/ }));
    expect(screen.getByRole("region", { name: "详情" })).toBeInTheDocument();
  });

  it("停靠态详情面板提供可键盘调宽的分隔手柄", async () => {
    localStorage.clear();
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 1440 });
    await renderWithProviders(
      <AppShell scope="global" topbar={<Topbar scope="global" />} statusBar={<StatusBar />} inspector={<Inspector />} skipLabel="跳">
        x
      </AppShell>,
    );
    await userEvent.click(screen.getByRole("button", { name: /详情面板/ }));
    const sep = screen.getByRole("separator", { name: /调整详情面板宽度/ });
    expect(sep).toBeInTheDocument();
    const before = Number(sep.getAttribute("aria-valuenow"));
    sep.focus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(Number(sep.getAttribute("aria-valuenow"))).toBeGreaterThan(before);
    localStorage.clear();
  });
});
