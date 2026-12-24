import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import { CommandPalette } from "./CommandPalette";
import type { Command } from "../../primitive/command-bus";

describe("CommandPalette（动作级命令面板）", () => {
  it("按分组展示资源与快捷动作，支持副标题模糊检索和键盘触发", async () => {
    const runService = vi.fn();
    const runTheme = vi.fn();
    const runDenied = vi.fn();
    const onOpenChange = vi.fn();

    const commands: Command[] = [
      {
        id: "res:service:nginx-edge",
        label: "nginx-edge",
        subtitle: "docker · nginx:1.27-alpine",
        badge: "服务 · running",
        group: "实时资源",
        keywords: ["service", "docker"],
        run: runService,
      },
      {
        id: "theme-glass",
        label: "切换主题：玻璃",
        group: "操作",
        keywords: ["theme", "glass"],
        run: runTheme,
      },
      {
        id: "new-service",
        label: "新建服务",
        group: "操作",
        disabledReason: "需要管理员权限",
        run: runDenied,
      },
    ];

    await renderWithProviders(
      <CommandPalette
        open
        onOpenChange={onOpenChange}
        commands={commands}
        title="命令面板"
        placeholder="搜索页面、资源或动作…"
        placeholderNarrow="搜索… "
        emptyText="没有匹配的结果"
      />,
    );

    expect(screen.getByText("实时资源")).toBeInTheDocument();
    expect(screen.getByText("docker · nginx:1.27-alpine")).toBeInTheDocument();
    expect(screen.getByText("服务 · running")).toBeInTheDocument();

    const input = screen.getByRole("combobox");
    // 通过副标题关键词检索具体服务
    await userEvent.type(input, "alpine");
    expect(screen.getByRole("option", { name: /nginx-edge/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /切换主题：玻璃/ })).not.toBeInTheDocument();

    await userEvent.keyboard("{Enter}");
    expect(runService).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);

    // 无权限条目回车不触发 run
    await userEvent.clear(input);
    await userEvent.type(input, "新建服务");
    await userEvent.keyboard("{Enter}");
    expect(runDenied).not.toHaveBeenCalled();
  });
});
