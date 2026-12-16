import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { SensitiveValue } from "./SensitiveValue";

vi.mock("../../i18n/i18n-context", () => ({
  useI18n: () => ({ t: (key: string) => ({ "sensitive.reveal": "临时查看", "sensitive.hide": "立即隐藏", "sensitive.partiallyHidden": "部分隐藏", "sensitive.masked": "敏感值已隐藏", "sensitive.revealFailed": "查看失败", "sensitive.temporary": "仅临时显示" }[key] ?? key) }),
}));

describe("SensitiveValue", () => {
  it("does not offer reveal for masked or unavailable values", async () => {
    const view = render(<SensitiveValue mode="masked" display="••••••••" />);
    expect(screen.queryByRole("button")).toBeNull();
    view.rerender(<SensitiveValue mode="unavailable" display="未记录（凭据）" />);
    expect(screen.getByText("未记录（凭据）")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows a backend-safe partial value without making the full value available", () => {
    render(<SensitiveValue mode="partial" display="138****5678" />);
    expect(screen.getByText("138****5678")).toBeTruthy();
    expect(screen.getByText("部分隐藏")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("reveals only through the feature callback and hides after a short interval", async () => {
    vi.useFakeTimers();
    const reveal = vi.fn(async () => "one-time-secret");
    render(<SensitiveValue mode="revealable" display="••••••••" reveal={reveal} revealFor={1000} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "临时查看" }));
      await Promise.resolve();
    });
    expect(screen.getByText("one-time-secret")).toBeTruthy();
    expect(reveal).toHaveBeenCalledOnce();
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByText("one-time-secret")).toBeNull();
    expect(screen.getByText("••••••••")).toBeTruthy();
    vi.useRealTimers();
  });

  it("hides a revealed value when the window loses focus", async () => {
    const reveal = vi.fn(async () => "short-lived-secret");
    render(<SensitiveValue mode="revealable" display="••••••••" reveal={reveal} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "临时查看" }));
      await Promise.resolve();
    });
    expect(screen.getByText("short-lived-secret")).toBeTruthy();
    fireEvent.blur(window);
    expect(screen.queryByText("short-lived-secret")).toBeNull();
  });

  it("discards a reveal that finishes after the window blurs", async () => {
    let resolveReveal: (value: string) => void = () => {};
    const reveal = vi.fn(() => new Promise<string>((resolve) => { resolveReveal = resolve; }));
    render(<SensitiveValue mode="revealable" display="••••••••" reveal={reveal} />);
    fireEvent.click(screen.getByRole("button", { name: "临时查看" }));
    fireEvent.blur(window);
    await act(async () => {
      resolveReveal("late-secret");
      await Promise.resolve();
    });
    expect(screen.queryByText("late-secret")).toBeNull();
    expect(screen.getByText("••••••••")).toBeTruthy();
  });

  it("shows only the latest reveal when an earlier one is still in flight", async () => {
    const pending: Array<(value: string) => void> = [];
    const reveal = vi.fn(() => new Promise<string>((resolve) => { pending.push(resolve); }));
    render(<SensitiveValue mode="revealable" display="••••••••" reveal={reveal} />);
    const button = screen.getByRole("button", { name: "临时查看" });
    fireEvent.click(button);
    fireEvent.click(button);
    await act(async () => {
      pending[1]?.("second-secret");
      await Promise.resolve();
    });
    await act(async () => {
      pending[0]?.("first-secret");
      await Promise.resolve();
    });
    expect(screen.getByText("second-secret")).toBeTruthy();
    expect(screen.queryByText("first-secret")).toBeNull();
  });
});
