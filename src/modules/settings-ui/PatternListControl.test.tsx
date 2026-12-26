import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import { PatternListControl } from "./PatternListControl";

function ControlledPatternList({
  initial = [],
  pattern = "[a-z0-9_.*-]+",
  maxItems = 3,
  disabled = false,
  onChangeSpy,
}: {
  initial?: string[];
  pattern?: string;
  maxItems?: number;
  disabled?: boolean;
  onChangeSpy?: (next: readonly string[]) => void;
}) {
  const [items, setItems] = useState<readonly string[]>(initial);
  return (
    <div>
      <span id="lbl">排除镜像模式</span>
      <PatternListControl
        value={items}
        pattern={pattern}
        maxItems={maxItems}
        disabled={disabled}
        labelId="lbl"
        onChange={(next) => {
          setItems(next);
          onChangeSpy?.(next);
        }}
      />
    </div>
  );
}

describe("PatternListControl 通配模式列表控件", () => {
  it("空列表展示空状态提示，输入合法条目并回车或失焦添加、去重并支持移除", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    await renderWithProviders(<ControlledPatternList onChangeSpy={spy} />);

    expect(screen.getByText("没有条目。")).toBeInTheDocument();
    const input = screen.getByPlaceholderText("输入后回车添加");

    await user.type(input, "redis-*");
    await user.keyboard("{Enter}");
    expect(screen.getByText("redis-*")).toBeInTheDocument();
    expect(spy).toHaveBeenLastCalledWith(["redis-*"]);

    await user.type(input, "redis-*");
    await user.keyboard("{Enter}");
    expect(spy).toHaveBeenCalledTimes(1);

    await user.type(input, "nginx_*");
    fireEvent.blur(input);
    expect(spy).toHaveBeenLastCalledWith(["redis-*", "nginx_*"]);

    await user.click(screen.getByRole("button", { name: "移除 redis-*" }));
    expect(spy).toHaveBeenLastCalledWith(["nginx_*"]);
    expect(screen.queryByText("redis-*")).toBeNull();
  });

  it("不符合正则格式或超出最大条目数时阻断提交并呈现内联告警", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    await renderWithProviders(<ControlledPatternList initial={["a", "b"]} maxItems={2} pattern="[a-z]+" onChangeSpy={spy} />);

    const input = screen.getByPlaceholderText("输入后回车添加");
    await user.type(input, "BAD!");
    await user.keyboard("{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent("“BAD!”不符合格式。");
    expect(spy).not.toHaveBeenCalled();

    await user.clear(input);
    await user.type(input, "valid");
    await user.keyboard("{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent("最多 2 项。");
    expect(spy).not.toHaveBeenCalled();
  });
});
