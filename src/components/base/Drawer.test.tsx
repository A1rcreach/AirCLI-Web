import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import { BREAKPOINTS } from "../../primitive/viewport";
import { Button } from "./Button";
import { Drawer } from "./Drawer";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./DropdownMenu";

function mockNarrowMatchMedia(initialNarrow: boolean) {
  let narrow = initialNarrow;
  const listeners = new Set<() => void>();
  const matchMedia = vi.fn((query: string) => {
    const isNarrowQuery = query === `(max-width: ${BREAKPOINTS.narrow - 1}px)`;
    return {
      get matches() {
        return isNarrowQuery ? narrow : false;
      },
      media: query,
      addEventListener: (_event: string, cb: () => void) => {
        if (isNarrowQuery) listeners.add(cb);
      },
      removeEventListener: (_event: string, cb: () => void) => {
        if (isNarrowQuery) listeners.delete(cb);
      },
    } as unknown as MediaQueryList;
  });
  Object.defineProperty(window, "matchMedia", { writable: true, configurable: true, value: matchMedia });
  return {
    setNarrow(next: boolean) {
      act(() => {
        narrow = next;
        for (const cb of listeners) cb();
      });
    },
  };
}

describe("Drawer 通用浮层抽屉", () => {
  const origMatchMedia = window.matchMedia;

  afterEach(() => {
    Object.defineProperty(window, "matchMedia", { writable: true, configurable: true, value: origMatchMedia });
  });

  it("通过 Portal 渲染为纯 fixed 浮层，不占业务容器文档流，且支持多方向与尺寸", async () => {
    mockNarrowMatchMedia(false);
    const { container } = await renderWithProviders(
      <div data-testid="host-area">
        <Drawer open side="left" size="lg" title="左侧大抽屉" description="测试说明">
          <p>抽屉正文</p>
        </Drawer>
      </div>,
    );

    const dialog = screen.getByRole("dialog", { name: "左侧大抽屉" });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAttribute("data-side", "left");
    expect(dialog).toHaveAttribute("data-size", "lg");
    expect(dialog.className).toContain("fixed");
    // 不应落在 host-area 文档流内部
    expect(container.querySelector('[data-testid="host-area"] [role="dialog"]')).toBeNull();
  });

  it("跨 640px 断点时实时切换为底部 Sheet 并展示顶部拖拽条与安全区底距", async () => {
    const vp = mockNarrowMatchMedia(false);
    await renderWithProviders(
      <Drawer open side="right" narrowSide="bottom" title="响应式抽屉">
        <p>正文</p>
      </Drawer>,
    );

    const dialog = screen.getByRole("dialog", { name: "响应式抽屉" });
    expect(dialog).toHaveAttribute("data-side", "right");
    expect(dialog.querySelector("[data-overlay-drag-handle]")).toBeNull();

    vp.setNarrow(true);
    expect(dialog).toHaveAttribute("data-side", "bottom");
    expect(dialog.querySelector("[data-overlay-drag-handle]")).not.toBeNull();
    expect(dialog.className).toContain("safe-area-inset-bottom");
  });

  it("non-modal 模式不渲染遮罩且允许操作底层元素，不会点击外部误关", async () => {
    mockNarrowMatchMedia(false);
    const user = userEvent.setup();
    const bgClick = vi.fn();

    await renderWithProviders(
      <div>
        <button type="button" onClick={bgClick}>
          底层列表项
        </button>
        <Drawer open mode="non-modal" title="比对抽屉">
          <p>非模态内容</p>
        </Drawer>
      </div>,
    );

    expect(document.querySelector("[data-drawer-scrim]")).toBeNull();
    await user.click(screen.getByRole("button", { name: "底层列表项" }));
    expect(bgClick).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog", { name: "比对抽屉" })).toBeInTheDocument();
  });

  it("脏态下拦截关闭按钮与 Escape，取消后保留输入，确认放弃后正常退场卸载并归还焦点", async () => {
    mockNarrowMatchMedia(false);
    document.documentElement.dataset.motion = "reduce";
    const user = userEvent.setup();

    function DirtyHarness() {
      const [open, setOpen] = useState(false);
      const [value, setValue] = useState("");
      return (
        <Drawer
          open={open}
          onOpenChange={setOpen}
          dirty={value.length > 0}
          title="编辑配置"
          trigger={<Button>打开抽屉</Button>}
        >
          <input aria-label="配置名" value={value} onChange={(e) => setValue(e.target.value)} />
        </Drawer>
      );
    }

    await renderWithProviders(<DirtyHarness />);
    const trigger = screen.getByRole("button", { name: "打开抽屉" });
    await user.click(trigger);

    const input = screen.getByLabelText("配置名");
    await user.type(input, "prod-edge");
    expect(input).toHaveValue("prod-edge");

    // 按 Escape 被脏态拦截，显示内联确认条
    await user.keyboard("{Escape}");
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByLabelText("配置名")).toHaveValue("prod-edge");

    // 点击继续编辑：取消确认条、不关抽屉、输入仍在
    await user.click(screen.getByRole("button", { name: "继续编辑" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText("配置名")).toHaveValue("prod-edge");

    // 点击遮罩同样被脏态拦截
    const scrim = document.querySelector<HTMLElement>("[data-drawer-scrim]");
    expect(scrim).not.toBeNull();
    if (scrim) await user.click(scrim);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "继续编辑" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText("配置名")).toHaveFocus();

    // 点击关闭按钮再次拦截，确认放弃后关闭并卸载
    await user.click(screen.getByRole("button", { name: "关闭" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "放弃更改" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "编辑配置" })).toBeNull();
    });
    expect(trigger).toHaveFocus();
  });

  it("嵌套 DropdownMenu 打开时按 Escape 先关闭子菜单，不误关父 Drawer", async () => {
    mockNarrowMatchMedia(false);
    document.documentElement.dataset.motion = "reduce";
    const user = userEvent.setup();

    function NestedHarness() {
      const [open, setOpen] = useState(true);
      return (
        <Drawer open={open} onOpenChange={setOpen} title="嵌套浮层抽屉">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button>更多操作</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem>复制配置</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </Drawer>
      );
    }

    await renderWithProviders(<NestedHarness />);
    await user.click(screen.getByRole("button", { name: "更多操作" }));
    expect(screen.getByRole("menuitem", { name: "复制配置" })).toBeInTheDocument();

    // 第一次 Escape：只关子菜单，父 Drawer 保持打开
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("menuitem", { name: "复制配置" })).toBeNull();
    });
    expect(screen.getByRole("dialog", { name: "嵌套浮层抽屉" })).toBeInTheDocument();

    // 第二次 Escape：才关父 Drawer
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "嵌套浮层抽屉" })).toBeNull();
    });
  });

  it("快速连续开关不卡死、不留重复浮层", async () => {
    mockNarrowMatchMedia(false);
    document.documentElement.dataset.motion = "reduce";

    function RapidHarness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen((o) => !o)}>
            切换
          </button>
          <Drawer open={open} onOpenChange={setOpen} title="快速切换抽屉">
            <p>内容</p>
          </Drawer>
        </div>
      );
    }

    await renderWithProviders(<RapidHarness />);
    const toggle = screen.getByRole("button", { name: "切换" });
    fireEvent.click(toggle);
    fireEvent.click(toggle);
    fireEvent.click(toggle);

    expect(screen.getAllByRole("dialog", { name: "快速切换抽屉" })).toHaveLength(1);
    fireEvent.click(toggle);
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "快速切换抽屉" })).toBeNull();
    });
  });
});
