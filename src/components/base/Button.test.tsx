import { readFileSync } from "node:fs";
import { join } from "node:path";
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

  it("button-styles.ts 中所有 disabled / aria-disabled 类名均为完整静态字面量（Tailwind v4 静态扫描可见）", () => {
    const source = readFileSync(join(import.meta.dirname, "button-styles.ts"), "utf8");
    // 禁止以任何形式在运行时给类名补 disabled: / aria-disabled: 前缀
    expect(source).not.toMatch(/(?:aria-)?disabled:\$\{/);
    expect(source).not.toMatch(/["'`](?:aria-)?disabled:["'`]\s*\+/);
    expect(source).not.toMatch(/\+\s*["'`](?:aria-)?disabled:["'`]/);
    // 正反成对：每个 disabled:X 都必须有对应的 aria-disabled:X 静态字面量
    const literals = new Set(source.match(/(?<![\w-])(?:aria-)?disabled:[^\s"']+/g) ?? []);
    const disabled = [...literals].filter((c) => c.startsWith("disabled:"));
    expect(disabled.length).toBeGreaterThan(0);
    for (const cls of disabled) {
      expect(literals.has("aria-" + cls), "missing aria-" + cls).toBe(true);
    }
  });
});
