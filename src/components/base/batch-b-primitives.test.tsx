import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TooltipProvider } from "./Tooltip";
import { SearchInput } from "./SearchInput";
import { RefreshButton } from "./RefreshButton";
import { NavigationCue } from "./NavigationCue";
import { HostPresenceIndicator, type HostPresenceState } from "./HostPresenceIndicator";
import { LifecycleGlyph, type LifecycleState } from "./LifecycleGlyph";
import { ThemePreviewSwatch } from "./ThemePreviewSwatch";

describe("Batch B L2 基础原语", () => {
  it("SearchInput 渲染图标与输入框并支持一键清空", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <SearchInput
        variant="pill"
        label="搜索主机"
        value="tokyo"
        onChange={onChange}
        placeholder="搜索主机名…"
      />,
    );
    expect(screen.getByRole("searchbox", { name: "搜索主机" })).toHaveValue("tokyo");
    const clearBtn = screen.getByRole("button", { name: "Clear search" });
    await user.click(clearBtn);
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("RefreshButton 默认纯图标无可见文字，传 label 时展示文字，loading 时旋转", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { rerender, container } = render(
      <TooltipProvider>
        <RefreshButton onClick={onClick} loading />
      </TooltipProvider>,
    );
    const btn = screen.getByRole("button", { name: "Refresh" });
    expect(btn.textContent).toBe("");
    expect(btn).toHaveAttribute("aria-busy", "true");
    expect(container.querySelector(".animate-spin")).not.toBeNull();
    await user.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <TooltipProvider>
        <RefreshButton onClick={onClick} label="立即刷新" />
      </TooltipProvider>,
    );
    expect(screen.getByRole("button", { name: "立即刷新" })).toHaveTextContent("立即刷新");
  });

  it("NavigationCue 区分 drill（ChevronRight）与 external（ArrowUpRight）", () => {
    const { container } = render(
      <div>
        <NavigationCue kind="drill" />
        <NavigationCue kind="external" />
      </div>,
    );
    expect(container.querySelector(".lucide-chevron-right")).not.toBeNull();
    expect(container.querySelector(".lucide-arrow-up-right")).not.toBeNull();
  });

  it("HostPresenceIndicator 支持全部主机连通性状态与无障碍标签", () => {
    const states: HostPresenceState[] = [
      "online",
      "joining",
      "reconnecting",
      "degraded",
      "warning",
      "offline",
      "maintenance",
      "critical",
    ];
    const { container } = render(
      <div>
        {states.map((state) => (
          <HostPresenceIndicator key={state} state={state} label={state} />
        ))}
      </div>,
    );
    for (const state of states) {
      expect(container.querySelector(`[data-host-presence="${state}"]`)).not.toBeNull();
    }
    expect(screen.getByRole("img", { name: "online" })).toBeInTheDocument();
  });

  it("LifecycleGlyph 支持全部服务生命周期几何字形", () => {
    const states: LifecycleState[] = [
      "running",
      "active",
      "starting",
      "reloading",
      "deploying",
      "degraded",
      "failed",
      "crashed",
      "stopped",
      "exited",
      "draining",
      "unknown",
    ];
    const { container } = render(
      <div>
        {states.map((state) => (
          <LifecycleGlyph key={state} state={state} label={state} />
        ))}
      </div>,
    );
    for (const state of states) {
      expect(container.querySelector(`[data-lifecycle-glyph="${state}"]`)).not.toBeNull();
    }
    expect(screen.getByRole("img", { name: "running" })).toBeInTheDocument();
  });

  it("ThemePreviewSwatch 通过挂载真实 data-theme 消费语义令牌，system 拼合 dark/light 双半片", () => {
    const { container } = render(
      <div>
        <ThemePreviewSwatch theme="dark" />
        <ThemePreviewSwatch theme="light" />
        <ThemePreviewSwatch theme="glass" />
        <ThemePreviewSwatch theme="system" />
        <ThemePreviewSwatch theme="dark" variant="dot" />
        <ThemePreviewSwatch theme="system" variant="dot" />
      </div>,
    );
    expect(container.querySelector('.ac-theme-swatch[data-theme="dark"]')).not.toBeNull();
    expect(container.querySelector('.ac-theme-swatch[data-theme="light"]')).not.toBeNull();
    expect(container.querySelector('.ac-theme-swatch[data-theme="glass"]')).not.toBeNull();
    const split = container.querySelector('.ac-theme-swatch[data-theme-preview="system"]');
    expect(split).not.toBeNull();
    expect(split?.querySelector('[data-theme="dark"]')).not.toBeNull();
    expect(split?.querySelector('[data-theme="light"]')).not.toBeNull();
    expect(container.querySelector('.ac-theme-swatch-dot[data-theme="dark"]')).not.toBeNull();
  });
});
