import { createRef, useState, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../testing/render-with-providers";
import { Button } from "../components/base/Button";
import { Card } from "../components/base/Card";
import { Dialog, DialogContent, DialogTrigger } from "../components/base/Dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../components/base/DropdownMenu";
import { SpotlightCard } from "../motion";
import { AppShell } from "../layout/AppShell";
import { Sidebar } from "../layout/Sidebar";
import { Topbar } from "../layout/Topbar";
import { StatusBar } from "../layout/StatusBar";
import {
  getThemeManifest,
  getThemePlugin,
  type ButtonSkinProps,
  type CardSkinProps,
  type OverlaySkinProps,
  type SidebarChromeSkinProps,
  type StageRendererProps,
  type ThemeName,
  type ThemePlugin,
  type ThemeRuntimeBundle,
  type TopbarChromeSkinProps,
} from "./theme";
import { ThemeProvider } from "./ThemeProvider";

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function ThemeHarness({
  initialTheme,
  resolvePlugin,
  children,
}: {
  initialTheme: ThemeName;
  resolvePlugin: (id: ThemeName) => ThemePlugin;
  children: ReactNode;
}) {
  const [theme, setTheme] = useState<ThemeName>(initialTheme);
  return (
    <ThemeProvider forced={theme} resolvePlugin={resolvePlugin}>
      <button type="button" data-testid="switch-dark" onClick={() => setTheme("dark")}>
        dark
      </button>
      <button type="button" data-testid="switch-glass" onClick={() => setTheme("glass")}>
        glass
      </button>
      <button type="button" data-testid="switch-violet" onClick={() => setTheme("violet")}>
        violet
      </button>
      {children}
    </ThemeProvider>
  );
}

function CustomButtonSkin({
  ref,
  variant,
  size,
  loading,
  blocked,
  defaultClassName,
  part: _part,
  children,
  ...rest
}: ButtonSkinProps) {
  void _part;
  return (
    <button
      ref={ref}
      data-custom-skin="button"
      data-skin-variant={variant}
      data-skin-size={size}
      data-skin-loading={String(loading)}
      data-skin-blocked={String(blocked)}
      className={defaultClassName}
      {...rest}
    >
      {children}
    </button>
  );
}

function CustomCardSkin({
  ref,
  as: Tag,
  surface,
  part,
  interactive,
  defaultClassName,
  children,
  ...rest
}: CardSkinProps) {
  return (
    <Tag
      ref={ref as never}
      data-custom-skin={part}
      data-surface={surface}
      data-interactive={String(interactive)}
      className={defaultClassName}
      {...rest}
    >
      {children}
    </Tag>
  );
}

function CustomOverlaySkin({
  ref,
  surface,
  part,
  width,
  narrow: _narrow,
  defaultClassName,
  children,
  ...rest
}: OverlaySkinProps) {
  void _narrow;
  return (
    <div
      ref={ref}
      data-custom-skin={`overlay-${part}`}
      data-surface={surface}
      data-width={width ?? ""}
      className={defaultClassName}
      {...rest}
    >
      {children}
    </div>
  );
}

function CustomSidebarChrome({
  ariaLabel,
  collapsed,
  defaultClassName,
  children,
}: SidebarChromeSkinProps) {
  return (
    <nav
      aria-label={ariaLabel}
      data-custom-skin="sidebar"
      data-collapsed={String(collapsed)}
      className={defaultClassName}
    >
      {children}
    </nav>
  );
}

function CustomTopbarChrome({ defaultClassName, children }: TopbarChromeSkinProps) {
  return (
    <header data-custom-skin="topbar" className={defaultClassName}>
      {children}
    </header>
  );
}

function CustomStage({ manifest, materialTier }: StageRendererProps) {
  return (
    <div data-testid="custom-stage" data-stage-theme={manifest.id} data-stage-tier={String(materialTier)} />
  );
}

describe("ThemePlugin Tier C 运行时懒加载与受控皮肤覆盖", () => {
  it("纯 Token 主题零加载调用，原语走零额外包装默认路径", async () => {
    const loadSpy = vi.fn();
    const resolvePlugin = (id: ThemeName): ThemePlugin => {
      if (id === "glass") {
        return { manifest: getThemeManifest(id), loadRuntime: loadSpy };
      }
      return getThemePlugin(id);
    };

    await renderWithProviders(
      <ThemeHarness initialTheme="dark" resolvePlugin={resolvePlugin}>
        <Button>默认按钮</Button>
        <Card data-testid="card">默认卡片</Card>
      </ThemeHarness>,
    );

    expect(loadSpy).not.toHaveBeenCalled();
    const btn = screen.getByRole("button", { name: "默认按钮" });
    expect(btn).not.toHaveAttribute("data-custom-skin");
    expect(btn).toHaveAttribute("data-part", "button");
    expect(screen.getByTestId("card")).toHaveAttribute("data-part", "card");
    expect(screen.getByTestId("card")).not.toHaveAttribute("data-custom-skin");
  });

  it("按需懒加载运行时包、挂载 StageRenderer，切回标准主题时立即卸载并执行 onMount 清理", async () => {
    const user = userEvent.setup();
    const deferred = createDeferred<ThemeRuntimeBundle>();
    const cleanup = vi.fn();
    const onMount = vi.fn(() => cleanup);
    const loadRuntime = vi.fn(() => deferred.promise);

    const glassPlugin: ThemePlugin = {
      manifest: getThemeManifest("glass"),
      loadRuntime,
    };
    const resolvePlugin = (id: ThemeName): ThemePlugin =>
      id === "glass" ? glassPlugin : getThemePlugin(id);

    await renderWithProviders(
      <ThemeHarness initialTheme="glass" resolvePlugin={resolvePlugin}>
        <AppShell
          sidebar={<Sidebar sections={[]} />}
          topbar={<Topbar scope="global" />}
          statusBar={<StatusBar />}
          skipLabel="跳到主内容"
        >
          <Button>操作</Button>
        </AppShell>
      </ThemeHarness>,
    );

    // 加载期间无缝回退默认渲染器，零闪烁零阻塞
    expect(loadRuntime).toHaveBeenCalledOnce();
    expect(screen.queryByTestId("custom-stage")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "操作" })).not.toHaveAttribute("data-custom-skin");

    await act(async () => {
      deferred.resolve({
        Stage: CustomStage,
        skins: {
          button: CustomButtonSkin,
          sidebarChrome: CustomSidebarChrome,
          topbarChrome: CustomTopbarChrome,
        },
        onMount,
      });
      await deferred.promise;
    });

    await waitFor(() => {
      expect(screen.getByTestId("custom-stage")).toBeInTheDocument();
    });
    expect(onMount).toHaveBeenCalledOnce();
    expect(cleanup).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "操作" })).toHaveAttribute("data-custom-skin", "button");
    expect(screen.getByRole("navigation", { name: "AirCreach" })).toHaveAttribute("data-custom-skin", "sidebar");
    expect(screen.getByRole("banner")).toHaveAttribute("data-custom-skin", "topbar");

    // 切回纯 Token 主题：立即卸载舞台、恢复默认皮肤并执行 onMount 清理函数
    await user.click(screen.getByTestId("switch-dark"));
    expect(cleanup).toHaveBeenCalledOnce();
    expect(screen.queryByTestId("custom-stage")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "操作" })).not.toHaveAttribute("data-custom-skin");
    expect(screen.getByRole("navigation", { name: "AirCreach" })).not.toHaveAttribute("data-custom-skin");
  });

  it("快速连续切换主题时丢弃过期 Promise，绝不执行过期包的 onMount 或覆盖当前皮肤", async () => {
    const user = userEvent.setup();
    const slowGlass = createDeferred<ThemeRuntimeBundle>();
    const fastViolet = createDeferred<ThemeRuntimeBundle>();
    const staleMount = vi.fn();
    const activeMount = vi.fn();

    const glassPlugin: ThemePlugin = {
      manifest: getThemeManifest("glass"),
      loadRuntime: () => slowGlass.promise,
    };
    const violetPlugin: ThemePlugin = {
      manifest: getThemeManifest("violet"),
      loadRuntime: () => fastViolet.promise,
    };
    const resolvePlugin = (id: ThemeName): ThemePlugin => {
      if (id === "glass") return glassPlugin;
      if (id === "violet") return violetPlugin;
      return getThemePlugin(id);
    };

    await renderWithProviders(
      <ThemeHarness initialTheme="glass" resolvePlugin={resolvePlugin}>
        <AppShell
          sidebar={<Sidebar sections={[]} />}
          topbar={<Topbar />}
          statusBar={<StatusBar />}
          skipLabel="跳到主内容"
        >
          <div>内容</div>
        </AppShell>
      </ThemeHarness>,
    );

    // 尚未加载完 glass 即切往 violet
    await user.click(screen.getByTestId("switch-violet"));

    await act(async () => {
      fastViolet.resolve({ Stage: CustomStage, onMount: activeMount });
      await fastViolet.promise;
    });
    await waitFor(() => {
      expect(screen.getByTestId("custom-stage")).toHaveAttribute("data-stage-theme", "violet");
    });
    expect(activeMount).toHaveBeenCalledOnce();

    // 过期的 glass Promise 迟到返回：必须被彻底丢弃
    await act(async () => {
      slowGlass.resolve({ Stage: CustomStage, onMount: staleMount });
      await slowGlass.promise;
    });

    expect(staleMount).not.toHaveBeenCalled();
    expect(screen.getByTestId("custom-stage")).toHaveAttribute("data-stage-theme", "violet");
  });

  it("Skin Override 替换视觉壳的同时 100% 保留 Headless 点击、不可用拦截、ARIA 与 ref 绑定", async () => {
    const user = userEvent.setup();
    const onActiveClick = vi.fn();
    const onBlockedClick = vi.fn();
    const onMenuSelect = vi.fn();
    const btnRef = createRef<HTMLButtonElement>();

    const bundle: ThemeRuntimeBundle = {
      skins: {
        button: CustomButtonSkin,
        card: CustomCardSkin,
        overlay: CustomOverlaySkin,
      },
    };
    const glassPlugin: ThemePlugin = {
      manifest: getThemeManifest("glass"),
      loadRuntime: () => Promise.resolve(bundle),
    };
    const resolvePlugin = (id: ThemeName): ThemePlugin =>
      id === "glass" ? glassPlugin : getThemePlugin(id);

    await renderWithProviders(
      <ThemeHarness initialTheme="glass" resolvePlugin={resolvePlugin}>
        <Button ref={btnRef} variant="primary" onClick={onActiveClick}>
          确认发布
        </Button>
        <Button unavailableReason="需要管理员权限" onClick={onBlockedClick}>
          危险删除
        </Button>
        <Card interactive data-testid="skinned-card">
          面板正文
        </Card>
        <SpotlightCard data-testid="skinned-spotlight">聚光正文</SpotlightCard>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button">打开菜单</button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={onMenuSelect}>重载服务</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Dialog>
          <DialogTrigger asChild>
            <button type="button">打开弹窗</button>
          </DialogTrigger>
          <DialogContent title="确认操作" width="sm">
            弹窗正文
          </DialogContent>
        </Dialog>
      </ThemeHarness>,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "确认发布" })).toHaveAttribute("data-custom-skin", "button");
    });

    // Button ref、点击、不可用拦截与 ARIA 描述均完整保留
    expect(btnRef.current).toBe(screen.getByRole("button", { name: "确认发布" }));
    await user.click(screen.getByRole("button", { name: "确认发布" }));
    expect(onActiveClick).toHaveBeenCalledOnce();

    const blockedBtn = screen.getByRole("button", { name: /危险删除/ });
    expect(blockedBtn).toHaveAttribute("data-custom-skin", "button");
    expect(blockedBtn).toHaveAttribute("aria-disabled", "true");
    expect(blockedBtn).toHaveAccessibleDescription("需要管理员权限");
    await user.click(blockedBtn);
    expect(onBlockedClick).not.toHaveBeenCalled();

    // Card 与 SpotlightCard 走 CardSkin 并保留语义属性
    expect(screen.getByTestId("skinned-card")).toHaveAttribute("data-custom-skin", "card");
    expect(screen.getByTestId("skinned-card")).toHaveAttribute("data-interactive", "true");
    expect(screen.getByTestId("skinned-spotlight")).toHaveAttribute("data-custom-skin", "spotlight-card");

    // DropdownMenuContent 走 OverlaySkin 并保留 Radix menu 交互
    await user.click(screen.getByRole("button", { name: "打开菜单" }));
    const menu = await screen.findByRole("menu");
    expect(menu).toHaveAttribute("data-custom-skin", "overlay-dropdown-menu");
    await user.click(screen.getByRole("menuitem", { name: "重载服务" }));
    expect(onMenuSelect).toHaveBeenCalledOnce();

    // DialogContent 走 OverlaySkin 并保留 Radix dialog 无障碍标题与关闭
    await user.click(screen.getByRole("button", { name: "打开弹窗" }));
    const dialog = await screen.findByRole("dialog", { name: "确认操作" });
    expect(dialog).toHaveAttribute("data-custom-skin", "overlay-dialog");
    expect(dialog).toHaveAttribute("data-width", "sm");
  });
});
