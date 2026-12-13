import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import { ConfirmButton } from "./ConfirmButton";

describe("ConfirmButton", () => {
  it("点一下只弹气泡，点确认才执行", async () => {
    const onConfirm = vi.fn();
    await renderWithProviders(<ConfirmButton question="重启网关？" onConfirm={onConfirm}>重启</ConfirmButton>);
    await userEvent.click(screen.getByRole("button", { name: "重启" }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByText("重启网关？")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "确认" }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("取消不执行", async () => {
    const onConfirm = vi.fn();
    await renderWithProviders(<ConfirmButton question="重启网关？" onConfirm={onConfirm}>重启</ConfirmButton>);
    await userEvent.click(screen.getByRole("button", { name: "重启" }));
    await userEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
