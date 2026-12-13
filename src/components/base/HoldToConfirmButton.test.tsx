import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen } from "@testing-library/react";
import { renderWithProviders } from "../../testing/render-with-providers";
import { HoldToConfirmButton } from "./HoldToConfirmButton";

describe("HoldToConfirmButton", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("按住满时长才确认", async () => {
    const onConfirm = vi.fn();
    await renderWithProviders(<HoldToConfirmButton onConfirm={onConfirm} holdMs={1000}>吊销</HoldToConfirmButton>);
    const button = screen.getByRole("button", { name: /吊销/ });
    fireEvent.pointerDown(button, { button: 0 });
    act(() => vi.advanceTimersByTime(999));
    expect(onConfirm).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("中途松开取消", async () => {
    const onConfirm = vi.fn();
    await renderWithProviders(<HoldToConfirmButton onConfirm={onConfirm} holdMs={1000}>吊销</HoldToConfirmButton>);
    const button = screen.getByRole("button", { name: /吊销/ });
    fireEvent.pointerDown(button, { button: 0 });
    act(() => vi.advanceTimersByTime(500));
    fireEvent.pointerUp(button);
    act(() => vi.advanceTimersByTime(2000));
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("键盘按住空格也能确认，并有操作说明", async () => {
    const onConfirm = vi.fn();
    await renderWithProviders(<HoldToConfirmButton onConfirm={onConfirm} holdMs={800}>吊销</HoldToConfirmButton>);
    const button = screen.getByRole("button", { name: /吊销/ });
    expect(button).toHaveAccessibleDescription(/按住 0\.8 秒确认/);
    fireEvent.keyDown(button, { key: " " });
    act(() => vi.advanceTimersByTime(800));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("不可用时按住无效", async () => {
    const onConfirm = vi.fn();
    await renderWithProviders(<HoldToConfirmButton onConfirm={onConfirm} holdMs={1200} unavailableReason="只读模式">吊销</HoldToConfirmButton>);
    fireEvent.pointerDown(screen.getByRole("button", { name: /吊销/ }), { button: 0 });
    act(() => vi.advanceTimersByTime(5000));
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
