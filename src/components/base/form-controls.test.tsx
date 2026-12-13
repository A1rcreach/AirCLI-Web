import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import { TextField } from "./TextField";
import { Switch } from "./Switch";
import { Badge } from "./Badge";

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

  it("Badge 状态带文字", async () => {
    await renderWithProviders(<Badge tone="danger" dot>failed</Badge>);
    expect(screen.getByText("failed")).toBeInTheDocument();
  });
});
