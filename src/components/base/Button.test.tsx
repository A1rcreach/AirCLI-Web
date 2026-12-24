import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import { Button } from "./Button";
import { buttonClassName, type ButtonVariant } from "./button-styles";

describe("Button", () => {
  it("点击触发 onClick", async () => {
    const onClick = vi.fn();
    await renderWithProviders(<Button onClick={onClick}>保存</Button>);
    await userEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("不可用时仍可聚焦、说明原因、点击无效", async () => {
    const onClick = vi.fn();
    await renderWithProviders(<Button onClick={onClick} unavailableReason="需要权限 access.role.edit">编辑角色</Button>);
    const button = screen.getByRole("button", { name: /编辑角色/ });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toBeDisabled();
    expect(button).toHaveAccessibleDescription("需要权限 access.role.edit");
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("实底与描边变体（primary / secondary / danger）在 disabled 与 aria-disabled 下统一使用禁用底色并屏蔽 hover 态", () => {
    for (const variant of ["primary", "secondary", "danger"] satisfies readonly ButtonVariant[]) {
      const cls = buttonClassName(variant, "md");
      for (const prefix of ["disabled:", "aria-disabled:"] as const) {
        expect(cls, `${variant} ${prefix}bg`).toContain(`${prefix}bg-(--button-disabled-bg)`);
        expect(cls, `${variant} ${prefix}fg`).toContain(`${prefix}text-(--button-disabled-fg)`);
        expect(cls, `${variant} ${prefix}hover-bg`).toContain(`${prefix}hover:bg-(--button-disabled-bg)`);
        expect(cls, `${variant} ${prefix}hover-brightness`).toContain(`${prefix}hover:brightness-100`);
        expect(cls, `${variant} ${prefix}hover-shadow`).toContain(`${prefix}hover:shadow-[inset_0_0_0_1px_var(--button-disabled-border)]`);
      }
    }
  });

  it("ghost 变体在 disabled 与 aria-disabled 下保持透明底、不染禁用实底并屏蔽 hover 染底", async () => {
    const cls = buttonClassName("ghost", "md");
    for (const prefix of ["disabled:", "aria-disabled:"] as const) {
      expect(cls).toContain(`${prefix}bg-transparent`);
      expect(cls).toContain(`${prefix}text-(--button-disabled-fg)`);
      expect(cls).toContain(`${prefix}hover:bg-transparent`);
      expect(cls).not.toContain(`${prefix}bg-(--button-disabled-bg)`);
    }

    await renderWithProviders(
      <>
        <Button variant="ghost" disabled>幽灵禁用</Button>
        <Button variant="ghost" unavailableReason="无权操作">幽灵不可用</Button>
      </>,
    );
    const disabledBtn = screen.getByRole("button", { name: "幽灵禁用" });
    const unavailableBtn = screen.getByRole("button", { name: /幽灵不可用/ });
    expect(disabledBtn).toBeDisabled();
    expect(disabledBtn.className).toContain("disabled:bg-transparent");
    expect(disabledBtn.className).not.toContain("disabled:bg-(--button-disabled-bg)");
    expect(unavailableBtn).toHaveAttribute("aria-disabled", "true");
    expect(unavailableBtn.className).toContain("aria-disabled:bg-transparent");
    expect(unavailableBtn.className).not.toContain("aria-disabled:bg-(--button-disabled-bg)");
  });
});
