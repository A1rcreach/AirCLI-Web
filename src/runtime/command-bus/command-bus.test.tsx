import { describe, expect, it, vi } from "vitest";
import { act, render, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { CommandBusProvider, useRegisterCommands, useRegisteredCommands, type Command } from ".";
import { CommandBusStore } from "./store";

const cmd = (id: string): Command => ({ id, label: id, group: "g", run: vi.fn() });
const wrapper = ({ children }: { children: ReactNode }) => <CommandBusProvider>{children}</CommandBusProvider>;

describe("命令总线仓库", () => {
  it("按 order 合并多个贡献者，同 order 按登记先后", () => {
    const bus = new CommandBusStore();
    bus.register("late", [cmd("c")], 10);
    bus.register("first", [cmd("a")], 0);
    bus.register("second", [cmd("b")], 0);
    expect(bus.getSnapshot().map((c) => c.id)).toEqual(["a", "b", "c"]);
  });

  it("同一命令 id 只保留排序靠前的一条，注销后恢复", () => {
    const bus = new CommandBusStore();
    bus.register("shell", [{ ...cmd("x"), label: "shell" }], 0);
    bus.register("page", [{ ...cmd("x"), label: "page" }], 5);
    expect(bus.getSnapshot().map((c) => c.label)).toEqual(["shell"]);
    bus.unregister("shell");
    expect(bus.getSnapshot().map((c) => c.label)).toEqual(["page"]);
  });

  it("快照引用稳定，变更时通知订阅者", () => {
    const bus = new CommandBusStore();
    const listener = vi.fn();
    bus.subscribe(listener);
    bus.register("a", [cmd("a")]);
    const snap = bus.getSnapshot();
    expect(bus.getSnapshot()).toBe(snap);
    expect(listener).toHaveBeenCalledTimes(1);
    bus.unregister("missing");
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("命令总线 React 接入", () => {
  it("挂载注册、更新替换、卸载自动注销", () => {
    const { result, rerender, unmount } = renderHook(
      ({ commands }: { commands: readonly Command[] }) => {
        useRegisterCommands("page", commands);
        return useRegisteredCommands();
      },
      { wrapper, initialProps: { commands: [cmd("a")] } },
    );
    expect(result.current.map((c) => c.id)).toEqual(["a"]);
    rerender({ commands: [cmd("b"), cmd("c")] });
    expect(result.current.map((c) => c.id)).toEqual(["b", "c"]);
    unmount();
  });

  it("页面卸载后其上下文命令从总线消失，壳命令保留", () => {
    function Shell() {
      useRegisterCommands("shell", [cmd("shell-go")], 0);
      return null;
    }
    function Page() {
      useRegisterCommands("page", [cmd("page-act")], 10);
      return null;
    }
    function Probe() {
      return <output>{useRegisteredCommands().map((c) => c.id).join(",")}</output>;
    }
    const view = render(
      <CommandBusProvider>
        <Shell />
        <Page />
        <Probe />
      </CommandBusProvider>,
    );
    expect(view.container.textContent).toBe("shell-go,page-act");
    act(() => {
      view.rerender(
        <CommandBusProvider>
          <Shell />
          <Probe />
        </CommandBusProvider>,
      );
    });
    expect(view.container.textContent).toBe("shell-go");
  });

  it("Provider 之外使用直接报错", () => {
    expect(() => renderHook(() => useRegisteredCommands())).toThrow(/CommandBusProvider/);
  });
});
