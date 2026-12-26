import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { Activity, Container, Cpu, Globe, Info, ScanSearch, ShieldCheck, TerminalSquare } from "lucide-react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../testing/render-with-providers";
import { AppShell } from "./AppShell";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { StatusBar } from "./StatusBar";
import { Inspector } from "./Inspector";
import { InspectorContent } from "./InspectorContent";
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

  it("中屏（1024px）详情面板以 Radix 浮层形态呈现：带遮罩、role=dialog 与 Escape 关闭，不走停靠分栏", async () => {
    document.documentElement.dataset.motion = "reduce";
    const origWidth = window.innerWidth;
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 1024 });
    try {
      const user = userEvent.setup();
      await renderWithProviders(
        <AppShell scope="global" topbar={<Topbar scope="global" />} statusBar={<StatusBar />} inspector={<Inspector />} skipLabel="跳">
          <ScrollRegion label="内容">主内容</ScrollRegion>
        </AppShell>,
      );

      await user.click(screen.getByRole("button", { name: /详情面板/ }));
      const dialog = screen.getByRole("dialog", { name: "详情" });
      expect(dialog).toBeInTheDocument();
      expect(dialog).toHaveAttribute("data-inspector-overlay", "right");
      expect(document.querySelector("[data-inspector-scrim]")).not.toBeNull();
      // 停靠分栏不渲染分隔手柄
      expect(screen.queryByRole("separator", { name: /调整详情面板宽度/ })).toBeNull();

      // 按 Escape 关闭
      await user.keyboard("{Escape}");
      await waitFor(() => {
        expect(screen.queryByRole("dialog", { name: "详情" })).toBeNull();
      });

      // 再次打开后点击遮罩关闭
      await user.click(screen.getByRole("button", { name: /详情面板/ }));
      const scrim = document.querySelector<HTMLElement>("[data-inspector-scrim]");
      expect(scrim).not.toBeNull();
      if (scrim) await user.click(scrim);
      await waitFor(() => {
        expect(screen.queryByRole("dialog", { name: "详情" })).toBeNull();
      });
    } finally {
      Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: origWidth });
    }
  });

  it("窄屏（390px）详情面板以底部浮层呈现：含顶部拖拽指示条、安全区底距与 Escape 关闭", async () => {
    document.documentElement.dataset.motion = "reduce";
    const origWidth = window.innerWidth;
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 390 });
    try {
      const user = userEvent.setup();
      await renderWithProviders(
        <AppShell scope="global" topbar={<Topbar scope="global" />} statusBar={<StatusBar />} inspector={<Inspector />} skipLabel="跳">
          <ScrollRegion label="内容">主内容</ScrollRegion>
        </AppShell>,
      );

      await user.click(screen.getByRole("button", { name: /详情面板/ }));
      const dialog = screen.getByRole("dialog", { name: "详情" });
      expect(dialog).toHaveAttribute("data-inspector-overlay", "bottom");
      expect(dialog.querySelector("[data-overlay-drag-handle]")).not.toBeNull();
      expect(dialog.className).toContain("safe-area-inset-bottom");
      expect(document.querySelector("[data-inspector-scrim]")).not.toBeNull();

      await user.keyboard("{Escape}");
      await waitFor(() => {
        expect(screen.queryByRole("dialog", { name: "详情" })).toBeNull();
      });
    } finally {
      Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: origWidth });
    }
  });

  it("详情面板在 1024px 浮层与 1440px 停靠之间动态跨断点切换时不丢失挂载内容", async () => {
    const origWidth = window.innerWidth;
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 1024 });
    try {
      await renderWithProviders(
        <AppShell scope="global" topbar={<Topbar scope="global" />} statusBar={<StatusBar />} inspector={<Inspector />} skipLabel="跳">
          <InspectorContent title="主机详情" onClose={() => {}}>
            <p>持续存在的详情正文</p>
          </InspectorContent>
        </AppShell>,
      );

      expect(screen.getByRole("dialog", { name: "主机详情" })).toBeInTheDocument();
      expect(screen.getByText("持续存在的详情正文")).toBeInTheDocument();

      // 跨越 1280px 断点切换到宽屏停靠态，等待旧浮层退场卸载完成后内容依然完好
      Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 1440 });
      window.dispatchEvent(new Event("resize"));

      await waitFor(() => {
        expect(screen.queryByRole("dialog", { name: "主机详情" })).toBeNull();
      });
      expect(screen.getByText("持续存在的详情正文")).toBeInTheDocument();
    } finally {
      Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: origWidth });
    }
  });

  it("Topbar 返回目标为首页时仅渲染纯 Home 图标（无文案、无 Tooltip）；返回业务页时渲染 ← 返回", async () => {
    const { routeHistoryStore } = await import("../navigation");
    routeHistoryStore.reset();

    // 场景 1：无站内历史（默认回落首页）-> 纯 Home 图标，无文案
    const first = await renderWithProviders(
      <AppShell
        scope="governance"
        topbar={<Topbar scope="governance" breadcrumbs={[{ id: "enroll", label: "节点接入", current: true }]} hasSidebar />}
        statusBar={<StatusBar />}
        inspector={<Inspector />}
        skipLabel="跳到主内容"
      >
        <ScrollRegion label="内容">治理页</ScrollRegion>
      </AppShell>,
      { route: "/governance/enroll" },
    );
    const homeLink = screen.getByRole("link", { name: "首页" });
    expect(homeLink).toHaveAttribute("href", "/overview");
    expect(homeLink.textContent).toBe("");
    first.unmount();

    // 场景 2：上一页是具体业务页 -> 渲染 ← 返回 按钮
    routeHistoryStore.reset();
    routeHistoryStore.sync("/hosts/tokyo-1/services", "/hosts/tokyo-1/services", 0);
    routeHistoryStore.updateTopTitle("/hosts/tokyo-1/services", "服务清单");
    routeHistoryStore.sync("/governance/enroll", "/governance/enroll", 1);

    await renderWithProviders(
      <AppShell
        scope="governance"
        topbar={<Topbar scope="governance" breadcrumbs={[{ id: "enroll", label: "节点接入", current: true }]} hasSidebar />}
        statusBar={<StatusBar />}
        inspector={<Inspector />}
        skipLabel="跳到主内容"
      >
        <ScrollRegion label="内容">治理页</ScrollRegion>
      </AppShell>,
      { route: "/governance/enroll" },
    );
    expect(screen.getByRole("button", { name: "返回" })).toBeInTheDocument();
    routeHistoryStore.reset();
  });

  it("PageScaffold 工具条静止态透明无底边，不渲染突兀黑条", async () => {
    const { PageScaffold } = await import("./PageScaffold");
    const { container } = await renderWithProviders(
      <PageScaffold title="服务清单" regionLabel="服务清单" toolbar={<div>筛选条</div>}>
        <div>列表内容</div>
      </PageScaffold>,
      { route: "/hosts/tokyo-1/services" },
    );
    const toolbar = container.querySelector("[data-scaffold-toolbar]");
    expect(toolbar).not.toBeNull();
    expect(toolbar).not.toHaveAttribute("data-stuck");
    expect(toolbar?.className).toContain("bg-transparent");
    expect(toolbar?.className).not.toContain("bg-stage/88");
  });
});
