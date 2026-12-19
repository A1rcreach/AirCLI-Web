import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./DropdownMenu";

describe("DropdownMenu", () => {
  it("支持分组标题、快捷键、危险语义与不可用原因副标题", async () => {
    const user = userEvent.setup();
    const onRun = vi.fn();
    const onBlocked = vi.fn();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button">更多操作</button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuGroup>
            <DropdownMenuLabel>运行控制</DropdownMenuLabel>
            <DropdownMenuItem shortcut="R" onSelect={onRun}>
              重载配置
            </DropdownMenuItem>
            <DropdownMenuItem unavailableReason="仅管理员可执行" onSelect={onBlocked}>
              暂停容器
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel tone="danger">危险操作</DropdownMenuLabel>
            <DropdownMenuItem tone="danger" onSelect={onRun}>
              删除容器
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    await user.click(screen.getByRole("button", { name: "更多操作" }));
    expect(screen.getByText("运行控制")).toBeInTheDocument();
    expect(screen.getByText("危险操作")).toBeInTheDocument();
    expect(screen.getByText("R")).toBeInTheDocument();
    expect(screen.getByText("仅管理员可执行")).toBeInTheDocument();

    const blockedItem = screen.getByRole("menuitem", { name: /暂停容器/ });
    expect(blockedItem).toHaveAttribute("aria-disabled", "true");
    await user.click(blockedItem);
    expect(onBlocked).not.toHaveBeenCalled();

    await user.click(screen.getByRole("menuitem", { name: /重载配置/ }));
    expect(onRun).toHaveBeenCalledTimes(1);
  });

  it("支持复选菜单项切换", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button">显示选项</button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuCheckboxItem checked={true} onCheckedChange={onChange}>
            时间戳
          </DropdownMenuCheckboxItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    await user.click(screen.getByRole("button", { name: "显示选项" }));
    const item = screen.getByRole("menuitemcheckbox", { name: "时间戳" });
    expect(item).toHaveAttribute("aria-checked", "true");
    await user.click(item);
    expect(onChange).toHaveBeenCalledWith(false);
  });
});
