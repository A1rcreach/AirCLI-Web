import { useId, useRef, useState } from "react";
import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import { Button } from "./Button";
import { InlineExpand } from "./InlineExpand";

describe("InlineExpand 受控内联展开卡片", () => {
  it("展开时自动聚焦首个输入框，关闭或按 Escape 时归还焦点到触发按钮，并绑定完整 ARIA 语义", async () => {
    document.documentElement.dataset.motion = "reduce";
    const user = userEvent.setup();

    function ControlledHarness() {
      const [open, setOpen] = useState(false);
      const triggerRef = useRef<HTMLButtonElement>(null);
      const panelId = useId();
      return (
        <div>
          <Button
            ref={triggerRef}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((o) => !o)}
          >
            新建项目
          </Button>
          <InlineExpand
            id={panelId}
            open={open}
            onOpenChange={setOpen}
            returnFocusRef={triggerRef}
            title="新建内联项"
            description="用于验证焦点流"
          >
            <input aria-label="项目名称" />
          </InlineExpand>
        </div>
      );
    }

    await renderWithProviders(<ControlledHarness />);
    const trigger = screen.getByRole("button", { name: "新建项目" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const region = screen.getByRole("region", { name: "新建内联项" });
    expect(region).toHaveAttribute("id", trigger.getAttribute("aria-controls"));
    expect(screen.getByLabelText("项目名称")).toHaveFocus();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "新建内联项" })).toBeNull();
    });
    expect(trigger).toHaveFocus();
  });

  it("脏态下拦截关闭与 Escape，取消后继续编辑保留输入，确认放弃后收起并卸载清理内部状态", async () => {
    document.documentElement.dataset.motion = "reduce";
    const user = userEvent.setup();

    function StatefulBody({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
      const [text, setText] = useState("");
      return (
        <input
          aria-label="内部输入"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            onDirtyChange(e.target.value.length > 0);
          }}
        />
      );
    }

    function DirtyHarness() {
      const [open, setOpen] = useState(true);
      const [dirty, setDirty] = useState(false);
      return (
        <div>
          <Button onClick={() => setOpen(true)}>重新展开</Button>
          <InlineExpand
            open={open}
            onOpenChange={(next) => {
              setOpen(next);
              if (!next) setDirty(false);
            }}
            dirty={dirty}
            title="带脏态保护的展开卡"
          >
            <StatefulBody onDirtyChange={setDirty} />
          </InlineExpand>
        </div>
      );
    }

    await renderWithProviders(<DirtyHarness />);
    const input = screen.getByLabelText("内部输入");
    await user.type(input, "hello");

    await user.click(screen.getByRole("button", { name: "关闭" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByLabelText("内部输入")).toHaveValue("hello");

    await user.click(screen.getByRole("button", { name: "继续编辑" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText("内部输入")).toHaveValue("hello");

    await user.keyboard("{Escape}");
    expect(screen.getByRole("alert")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "放弃更改" }));

    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "带脏态保护的展开卡" })).toBeNull();
    });

    // 默认 unmountOnExit=true：再次展开后内部状态已清零
    await user.click(screen.getByRole("button", { name: "重新展开" }));
    expect(screen.getByLabelText("内部输入")).toHaveValue("");
  });

  it("支持非受控 defaultOpen 与 unmountOnExit=false 保留内部状态", async () => {
    document.documentElement.dataset.motion = "reduce";
    const user = userEvent.setup();

    await renderWithProviders(
      <InlineExpand defaultOpen unmountOnExit={false} title="非受控展开卡">
        <input aria-label="保留输入" defaultValue="cached" />
      </InlineExpand>,
    );

    expect(screen.getByRole("region", { name: "非受控展开卡" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "关闭" }));
    const wrapper = document.querySelector("[data-inline-expand-wrapper]");
    expect(wrapper).toHaveAttribute("aria-hidden", "true");
    // DOM 仍保留
    expect(screen.getByDisplayValue("cached")).toBeInTheDocument();
  });
});
