import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import { TextField } from "./TextField";
import { Switch } from "./Switch";
import { Badge } from "./Badge";
import { ListField } from "./ListField";
import { useState } from "react";

function ListHarness({ onChange }: { onChange: (v: readonly string[]) => void }) {
  const [value, setValue] = useState<readonly string[]>(["1.1.1.1"]);
  return <ListField label="容器 DNS" value={value} onChange={(v) => (setValue(v), onChange(v))} />;
}

describe("表单控件", () => {
  it("TextField 关联标签与错误", async () => {
    await renderWithProviders(<TextField label="站点域名" error="域名已被使用" />);
    const input = screen.getByLabelText("站点域名");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("域名已被使用");
  });

  it("Switch 可切换", async () => {
    const onChange = vi.fn();
    await renderWithProviders(<Switch label="开机启用" onCheckedChange={onChange} />);
    await userEvent.click(screen.getByRole("switch", { name: "开机启用" }));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("ListField：回车或逗号加一项，粘贴按分隔切开，退格删最后一项，失焦时把草稿加进去", async () => {
    const onChange = vi.fn();
    await renderWithProviders(<ListHarness onChange={onChange} />);
    const input = screen.getByRole("textbox", { name: /容器 DNS/ });
    await userEvent.type(input, "8.8.8.8{Enter}9.9.9.9,");
    expect(onChange).toHaveBeenLastCalledWith(["1.1.1.1", "8.8.8.8", "9.9.9.9"]);
    await userEvent.type(input, "{Backspace}");
    expect(onChange).toHaveBeenLastCalledWith(["1.1.1.1", "8.8.8.8"]);
    await userEvent.click(input);
    await userEvent.paste("a, b\nc");
    expect(onChange).toHaveBeenLastCalledWith(["1.1.1.1", "8.8.8.8", "a", "b", "c"]);
    await userEvent.type(input, "tail");
    await userEvent.tab();
    expect(onChange).toHaveBeenLastCalledWith(["1.1.1.1", "8.8.8.8", "a", "b", "c", "tail"]);
  });

  it("Badge 状态带文字", async () => {
    await renderWithProviders(<Badge tone="danger" dot>failed</Badge>);
    expect(screen.getByText("failed")).toBeInTheDocument();
  });
});
