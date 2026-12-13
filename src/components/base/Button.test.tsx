import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import { Button } from "./Button";

describe("Button", () => {
  it("点击触发 onClick", async () => {
    const onClick = vi.fn();
    await renderWithProviders(<Button onClick={onClick}>保存</Button>);
    await userEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("不可用时仍可聚焦、说明原因、点击无效", async () => {
    const onClick = vi.fn();
    await renderWithProviders(<Button onClick={onClick} unavailableReason="需要权限 policy.role.edit">编辑角色</Button>);
    const button = screen.getByRole("button", { name: /编辑角色/ });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toBeDisabled();
    expect(button).toHaveAccessibleDescription("需要权限 policy.role.edit");
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});
