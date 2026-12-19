import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import {
  clampHudPosition,
  cornerPosition,
  nearestCorner,
  resolveHudPlacement,
  snapToNearestCorner,
} from "./hudPlacement";
import { isPerfHudHotkey } from "./hudHotkey";
import { altChordOf, ShortcutDispatcher } from "../keyboard";
import { getPerfPrefs, PERF_PREFS_STORAGE_KEY, resetPerfPrefsCache, updatePerfPrefs } from "./prefs";
import { clearRenderQualityAttributes } from "./quality";

afterEach(() => {
  localStorage.removeItem(PERF_PREFS_STORAGE_KEY);
  resetPerfPrefsCache(localStorage);
  clearRenderQualityAttributes();
  vi.useRealTimers();
});

const viewport = { width: 1000, height: 800 };
const size = { width: 200, height: 100 };
const insets = { top: 60, right: 12, bottom: 40, left: 12 };

describe("四角吸附与视口钳制算法", () => {
  it("拖拽坐标被钳制在视口安全边距内", () => {
    expect(clampHudPosition({ x: -500, y: -500 }, size, viewport, insets)).toEqual({ x: 12, y: 60 });
    expect(clampHudPosition({ x: 5000, y: 5000 }, size, viewport, insets)).toEqual({ x: 788, y: 660 });
    expect(clampHudPosition({ x: 300, y: 300 }, size, viewport, insets)).toEqual({ x: 300, y: 300 });
  });

  it("面板大于可用空间时钳制到左上安全边距，不会反向越界", () => {
    expect(clampHudPosition({ x: 50, y: 50 }, { width: 2000, height: 2000 }, viewport, insets)).toEqual({ x: 12, y: 60 });
  });

  it("四个吸附角落在各自安全边距角点", () => {
    expect(cornerPosition("top-left", size, viewport, insets)).toEqual({ x: 12, y: 60 });
    expect(cornerPosition("top-right", size, viewport, insets)).toEqual({ x: 788, y: 60 });
    expect(cornerPosition("bottom-left", size, viewport, insets)).toEqual({ x: 12, y: 660 });
    expect(cornerPosition("bottom-right", size, viewport, insets)).toEqual({ x: 788, y: 660 });
  });

  it("按面板中心所在象限判定最近角，松手吸附并记录吸附角", () => {
    expect(nearestCorner({ x: 100, y: 100 }, size, viewport, insets)).toBe("top-left");
    expect(nearestCorner({ x: 700, y: 120 }, size, viewport, insets)).toBe("top-right");
    expect(nearestCorner({ x: 80, y: 600 }, size, viewport, insets)).toBe("bottom-left");
    expect(nearestCorner({ x: 600, y: 500 }, size, viewport, insets)).toBe("bottom-right");
    expect(snapToNearestCorner({ x: 650, y: 90 }, size, viewport, insets)).toEqual({ x: 788, y: 60, corner: "top-right" });
  });

  it("持久化落位解析：吸附角为锚点（尺寸变化后仍贴角），自由坐标则重新钳制", () => {
    const badge = { width: 120, height: 32 };
    expect(resolveHudPlacement({ x: 788, y: 660, corner: "bottom-right" }, badge, viewport, insets)).toEqual({
      x: 868,
      y: 728,
      corner: "bottom-right",
    });
    const shrunk = { width: 500, height: 400 };
    expect(resolveHudPlacement({ x: 788, y: 300, corner: null }, size, shrunk, insets)).toEqual({
      x: 288,
      y: 260,
      corner: null,
    });
  });
});

describe("Alt+Shift+P 物理键码判定", () => {
  const base = { code: "KeyP", altKey: true, shiftKey: true, ctrlKey: false, metaKey: false };

  it("仅 Alt+Shift+P 命中；macOS Option 产生的特殊字符不影响物理键码判定", () => {
    expect(isPerfHudHotkey(base)).toBe(true);
    expect(isPerfHudHotkey({ ...base, ctrlKey: true })).toBe(false);
    expect(isPerfHudHotkey({ ...base, metaKey: true })).toBe(false);
    expect(isPerfHudHotkey({ ...base, altKey: false })).toBe(false);
    expect(isPerfHudHotkey({ ...base, shiftKey: false })).toBe(false);
    expect(isPerfHudHotkey({ ...base, code: "KeyO" })).toBe(false);
  });

  it("唯一分发器按物理键码把 Alt+Shift+P 归一为 alt+shift+p，Ctrl/Cmd 组合不归一", () => {
    expect(altChordOf(base)).toBe("alt+shift+p");
    expect(altChordOf({ ...base, shiftKey: false })).toBe("alt+p");
    expect(altChordOf({ ...base, ctrlKey: true })).toBeNull();
    expect(altChordOf({ ...base, metaKey: true })).toBeNull();
    expect(altChordOf({ ...base, altKey: false })).toBeNull();
    expect(altChordOf({ ...base, code: "Digit1" })).toBeNull();
  });

  it("唯一分发器：alt+shift+p 触发登记的回调，焦点在输入控件内时不触发", () => {
    const d = new ShortcutDispatcher();
    let calls = 0;
    d.register({ id: "perf-hud", keys: "alt+shift+p", run: () => void (calls += 1) });
    expect(d.handle("alt+shift+p", { inEditable: true, now: 0 })).toBe(false);
    expect(calls).toBe(0);
    expect(d.handle("alt+shift+p", { inEditable: false, now: 0 })).toBe(true);
    expect(calls).toBe(1);
  });

});

function pressHotkey(target: Element | Window = window, init: KeyboardEventInit = {}) {
  fireEvent.keyDown(target, { code: "KeyP", key: "P", altKey: true, shiftKey: true, ...init });
}

async function findHud() {
  return waitFor(() => {
    const hud = document.querySelector<HTMLElement>("[data-perf-hud]");
    expect(hud).not.toBeNull();
    if (!hud) throw new Error("性能观测浮窗未挂载");
    return hud;
  });
}

describe("轨 A 观测浮窗壳：默认零挂载、快捷键与轨 A/B 解耦", () => {
  it("默认关闭时零面板 DOM、无任何常驻触发按钮，Alt+Shift+P 开启后再按关闭", async () => {
    await renderWithProviders(<div />, { theme: "dark" });
    expect(document.querySelector("[data-perf-hud]")).toBeNull();
    expect(document.querySelectorAll("button")).toHaveLength(0);

    pressHotkey();
    const hud = await findHud();
    expect(hud.getAttribute("data-perf-observer")).toBe("pure");
    expect(getPerfPrefs().hudEnabled).toBe(true);

    pressHotkey();
    await waitFor(() => expect(document.querySelector("[data-perf-hud]")).toBeNull());
    expect(getPerfPrefs().hudEnabled).toBe(false);
  });

  it("焦点在输入框内时忽略 Alt+Shift+P；Ctrl/Cmd+Shift+P 不触发", async () => {
    await renderWithProviders(
<input aria-label="搜索" />,
      { theme: "dark" },
    );
    const input = screen.getByRole("textbox", { name: "搜索" });
    input.focus();
    pressHotkey(input);
    expect(getPerfPrefs().hudEnabled).toBe(false);

    pressHotkey(window, { ctrlKey: true });
    pressHotkey(window, { metaKey: true });
    expect(getPerfPrefs().hudEnabled).toBe(false);
    expect(document.querySelector("[data-perf-hud]")).toBeNull();
  });

  it("开关浮窗不改写轨 B 偏好，浮窗内也没有任何反向控制质量调节的控件", async () => {
    const before = getPerfPrefs();
    await renderWithProviders(<div />, { theme: "dark" });
    pressHotkey();
    const hud = await findHud();
    const after = getPerfPrefs();
    expect(after.autoDowngrade).toBe(before.autoDowngrade);
    expect(after.manualTierOverride).toBe(before.manualTierOverride);
    expect(hud.textContent).not.toContain("恢复自动档位");
    const labels = [...hud.querySelectorAll("button")].map((b) => b.getAttribute("aria-label") ?? b.textContent);
    expect(labels.some((l) => /档位|tier|质量|quality/i.test(l ?? ""))).toBe(false);
    expect(hud.querySelector("[data-hud-quality]")).not.toBeNull();
  });
});

describe("轨 A 观测浮窗主体：拖拽吸附、迷你徽章与空闲透明", () => {
  beforeEach(() => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1000 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
  });

  function mockRect(el: HTMLElement, width: number, height: number) {
    el.getBoundingClientRect = () => {
      const left = Number.parseFloat(el.style.left) || 0;
      const top = Number.parseFloat(el.style.top) || 0;
      return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) };
    };
  }

  it("默认落在右下角；标题栏拖拽实时钳制，松手吸附最近角并持久化自由坐标与吸附角", async () => {
    updatePerfPrefs({ hudEnabled: true });
    await renderWithProviders(<div />, { theme: "dark" });
    const hud = await findHud();
    mockRect(hud, 288, 200);
    fireEvent(window, new Event("resize"));
    await waitFor(() => expect(hud).toHaveAttribute("data-hud-corner", "bottom-right"));

    const handle = hud.querySelector<HTMLElement>("[data-hud-drag-handle]") ?? hud;
    const startLeft = Number.parseFloat(hud.style.left);
    const startTop = Number.parseFloat(hud.style.top);
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: startLeft + 10, clientY: startTop + 10 });
    // 拖向左上并越过边界：实时钳制
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: -400, clientY: -400 });
    expect(hud).toHaveAttribute("data-hud-dragging", "true");
    expect(Number.parseFloat(hud.style.left)).toBe(12);
    // 拖到右上象限
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 900, clientY: 80 });
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: 900, clientY: 80 });

    await waitFor(() => expect(hud).toHaveAttribute("data-hud-corner", "top-right"));
    expect(hud).not.toHaveAttribute("data-hud-dragging");
    const placement = getPerfPrefs().hudPlacement;
    expect(placement.corner).toBe("top-right");
    expect(placement.y).toBeGreaterThanOrEqual(12);
    expect(JSON.parse((localStorage.getItem(PERF_PREFS_STORAGE_KEY) ?? "{}")).hudPlacement.corner).toBe("top-right");
  });

  it("手柄内按钮按下不启动拖拽", async () => {
    updatePerfPrefs({ hudEnabled: true });
    await renderWithProviders(<div />, { theme: "dark" });
    const hud = await findHud();
    const close = screen.getByRole("button", { name: /关闭性能 HUD/ });
    fireEvent.pointerDown(close, { button: 0, pointerId: 2, clientX: 0, clientY: 0 });
    expect(hud).not.toHaveAttribute("data-hud-dragging");
  });

  it("迷你徽章：按钮与双击均可折叠/展开，并持久化", async () => {
    const user = userEvent.setup();
    updatePerfPrefs({ hudEnabled: true });
    await renderWithProviders(<div />, { theme: "dark" });
    const hud = await findHud();
    expect(hud).toHaveAttribute("data-hud-mode", "panel");

    await user.click(screen.getByRole("button", { name: /折叠为迷你徽章/ }));
    expect(hud).toHaveAttribute("data-hud-mode", "badge");
    expect(getPerfPrefs().hudMinimized).toBe(true);
    expect(hud.querySelector("dl")).toBeNull();

    fireEvent.doubleClick(hud.querySelector("[data-hud-drag-handle]") ?? hud);
    expect(hud).toHaveAttribute("data-hud-mode", "panel");
    expect(getPerfPrefs().hudMinimized).toBe(false);

    await user.click(screen.getByRole("button", { name: /关闭性能 HUD/ }));
    await waitFor(() => expect(document.querySelector("[data-perf-hud]")).toBeNull());
  });

  it("空闲数秒后轻微降透明，悬停立即恢复", async () => {
    updatePerfPrefs({ hudEnabled: true });
    await renderWithProviders(<div />, { theme: "dark" });
    const hud = await findHud();
    vi.useFakeTimers();
    fireEvent.pointerLeave(hud);
    expect(hud).not.toHaveAttribute("data-hud-idle");
    act(() => {
      vi.advanceTimersByTime(3100);
    });
    expect(hud).toHaveAttribute("data-hud-idle", "true");
    fireEvent.pointerEnter(hud);
    expect(hud).not.toHaveAttribute("data-hud-idle");
  });
});
