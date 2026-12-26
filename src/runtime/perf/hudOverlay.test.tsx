import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import {
  anchorEdges,
  HUD_SNAP_THRESHOLD,
  isSameAnchorKind,
  parseHudPlacement,
  resolveHudPlacement,
  snapHudPlacement,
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

describe("自由停放、弱磁吸与视口钳制算法", () => {
  it("拖拽坐标被钳制在视口安全边距内", () => {
    const farTopLeft = snapHudPlacement({ x: -500, y: -500 }, size, viewport, insets);
    expect({ x: farTopLeft.x, y: farTopLeft.y }).toEqual({ x: 12, y: 60 });
    const farBottomRight = snapHudPlacement({ x: 5000, y: 5000 }, size, viewport, insets);
    expect({ x: farBottomRight.x, y: farBottomRight.y }).toEqual({ x: 788, y: 660 });
    const inside = snapHudPlacement({ x: 300, y: 300 }, size, viewport, insets);
    expect({ x: inside.x, y: inside.y }).toEqual({ x: 300, y: 300 });
  });

  it("面板大于可用空间时钳制到左上安全边距，不会反向越界", () => {
    const oversized = snapHudPlacement({ x: 50, y: 50 }, { width: 2000, height: 2000 }, viewport, insets);
    expect({ x: oversized.x, y: oversized.y }).toEqual({ x: 12, y: 60 });
  });

  it("四个吸附角落在各自安全边距角点", () => {
    const corner = (c: "top-left" | "top-right" | "bottom-left" | "bottom-right") =>
      resolveHudPlacement({ kind: "corner", corner: c }, size, viewport, insets);
    expect(corner("top-left")).toEqual({ x: 12, y: 60 });
    expect(corner("top-right")).toEqual({ x: 788, y: 60 });
    expect(corner("bottom-left")).toEqual({ x: 12, y: 660 });
    expect(corner("bottom-right")).toEqual({ x: 788, y: 660 });
  });

  it("弱磁吸判定：远离边缘自由停放（归一化比例），单轴进阈值吸附 edge，双轴进阈值吸附 corner", () => {
    expect(HUD_SNAP_THRESHOLD).toBe(20);
    // 可用区间：x ∈ [12, 788]（span=776），y ∈ [60, 660]（span=600）
    const freeMid = snapHudPlacement({ x: 400, y: 360 }, size, viewport, insets);
    expect(freeMid.x).toBe(400);
    expect(freeMid.y).toBe(360);
    expect(freeMid.placement).toEqual({ kind: "free", rx: 0.5, ry: 0.5 });

    // 恰好超出阈值（left=12+21=33, top=60+21=81）保持 free
    const justFree = snapHudPlacement({ x: 33, y: 81 }, size, viewport, insets);
    expect(justFree.x).toBe(33);
    expect(justFree.y).toBe(81);
    expect(justFree.placement.kind).toBe("free");

    // 四边弱磁吸（恰好落在阈值边界 20px 内，保留归一化 ratio）
    const topMid = snapHudPlacement({ x: 400, y: 80 }, size, viewport, insets);
    expect(topMid).toEqual({ x: 400, y: 60, placement: { kind: "edge", edge: "top", ratio: 0.5 } });

    const bottomMid = snapHudPlacement({ x: 400, y: 640 }, size, viewport, insets);
    expect(bottomMid).toEqual({ x: 400, y: 660, placement: { kind: "edge", edge: "bottom", ratio: 0.5 } });

    const leftMid = snapHudPlacement({ x: 32, y: 360 }, size, viewport, insets);
    expect(leftMid).toEqual({ x: 12, y: 360, placement: { kind: "edge", edge: "left", ratio: 0.5 } });

    const rightMid = snapHudPlacement({ x: 768, y: 360 }, size, viewport, insets);
    expect(rightMid).toEqual({ x: 788, y: 360, placement: { kind: "edge", edge: "right", ratio: 0.5 } });

    // 四角弱磁吸
    expect(snapHudPlacement({ x: 25, y: 70 }, size, viewport, insets)).toEqual({
      x: 12,
      y: 60,
      placement: { kind: "corner", corner: "top-left" },
    });
    expect(snapHudPlacement({ x: 775, y: 75 }, size, viewport, insets)).toEqual({
      x: 788,
      y: 60,
      placement: { kind: "corner", corner: "top-right" },
    });
    expect(snapHudPlacement({ x: 20, y: 650 }, size, viewport, insets)).toEqual({
      x: 12,
      y: 660,
      placement: { kind: "corner", corner: "bottom-left" },
    });
    expect(snapHudPlacement({ x: 780, y: 650 }, size, viewport, insets)).toEqual({
      x: 788,
      y: 660,
      placement: { kind: "corner", corner: "bottom-right" },
    });
  });

  it("三态归一化锚点解析：跨分辨率与折叠态保持居中/贴边/贴角，且严格拒绝旧格式", () => {
    const badge = { width: 120, height: 32 };
    // corner：缩小后仍贴右下角
    expect(resolveHudPlacement({ kind: "corner", corner: "bottom-right" }, badge, viewport, insets)).toEqual({
      x: 868,
      y: 728,
    });
    // edge：顶部居中在 1000px 与 1440px 下均精确居中
    expect(resolveHudPlacement({ kind: "edge", edge: "top", ratio: 0.5 }, badge, viewport, insets)).toEqual({
      x: 440,
      y: 60,
    });
    expect(resolveHudPlacement({ kind: "edge", edge: "top", ratio: 0.5 }, size, { width: 1440, height: 900 }, insets)).toEqual({
      x: 620,
      y: 60,
    });
    // edge：右侧居中在折叠为徽章后仍紧贴右安全边且居中
    expect(resolveHudPlacement({ kind: "edge", edge: "right", ratio: 0.5 }, badge, viewport, insets)).toEqual({
      x: 868,
      y: 394,
    });
    // free：缩放视口按比例平滑保位，不越界（minY=60, maxY=260, 中点=160）
    expect(resolveHudPlacement({ kind: "free", rx: 0.5, ry: 0.5 }, size, { width: 500, height: 400 }, insets)).toEqual({
      x: 150,
      y: 160,
    });
    // 严格校验与辅助判定
    expect(parseHudPlacement({ kind: "edge", edge: "top", ratio: 0.5 })).toEqual({ kind: "edge", edge: "top", ratio: 0.5 });
    expect(parseHudPlacement({ kind: "edge", edge: "top", ratio: 1.5 })).toEqual({ kind: "corner", corner: "bottom-right" });
    expect(parseHudPlacement({ kind: "free", rx: -0.1, ry: 0.5 })).toEqual({ kind: "corner", corner: "bottom-right" });
    expect(parseHudPlacement({ x: 10, y: 20, corner: "top-left" })).toEqual({ kind: "corner", corner: "bottom-right" });
    expect(anchorEdges({ kind: "corner", corner: "top-right" })).toEqual({ top: true, right: true, bottom: false, left: false });
    expect(anchorEdges({ kind: "edge", edge: "left", ratio: 0.3 })).toEqual({ top: false, right: false, bottom: false, left: true });
    expect(anchorEdges({ kind: "free", rx: 0.5, ry: 0.5 })).toEqual({ top: false, right: false, bottom: false, left: false });
    expect(isSameAnchorKind({ kind: "free", rx: 0.1, ry: 0.2 }, { kind: "free", rx: 0.8, ry: 0.9 })).toBe(true);
    expect(isSameAnchorKind({ kind: "edge", edge: "top", ratio: 0.1 }, { kind: "edge", edge: "bottom", ratio: 0.1 })).toBe(false);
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

  function parseTranslate(el: HTMLElement): { x: number; y: number } {
    const match = /translate3d\((-?\d+(?:\.\d+)?)px,\s*(-?\d+(?:\.\d+)?)px/.exec(el.style.transform);
    return { x: match ? Number(match[1]) : 0, y: match ? Number(match[2]) : 0 };
  }

  function mockRect(el: HTMLElement, width: number, height: number) {
    el.getBoundingClientRect = () => {
      const { x: left, y: top } = parseTranslate(el);
      return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) };
    };
  }

  it("合成层 translate3d 拖拽：默认右下角，自由区停放并持久化归一化比例，边缘/角落吸附显示指示线", async () => {
    updatePerfPrefs({ hudEnabled: true });
    await renderWithProviders(<div />, { theme: "dark" });
    const hud = await findHud();
    mockRect(hud, 288, 200);
    fireEvent(window, new Event("resize"));
    await waitFor(() => {
      expect(hud).toHaveAttribute("data-hud-placed", "true");
      expect(hud).toHaveAttribute("data-hud-anchor", "corner");
      expect(hud).toHaveAttribute("data-hud-corner", "bottom-right");
    });

    const handle = hud.querySelector<HTMLElement>("[data-hud-drag-handle]") ?? hud;
    const start = parseTranslate(hud);
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: start.x + 10, clientY: start.y + 10 });

    // 拖向左上越界：实时钳制至 (12, 12) 并吸附 top-left，显示 top + left 磁吸指示线
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: -400, clientY: -400 });
    expect(hud).toHaveAttribute("data-hud-dragging", "true");
    await waitFor(() => expect(parseTranslate(hud)).toEqual({ x: 12, y: 12 }));
    expect(hud).toHaveAttribute("data-hud-anchor", "corner");
    expect(hud).toHaveAttribute("data-hud-corner", "top-left");
    expect(hud.querySelector('[data-hud-snap-indicator="top"]')).not.toBeNull();
    expect(hud.querySelector('[data-hud-snap-indicator="left"]')).not.toBeNull();

    // 拖到视口中央自由区（可用 span: x=688, y=576，中心 356, 300）：隐藏指示线，松手持久化 free 归一化比例
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 366, clientY: 310 });
    expect(hud.querySelector("[data-hud-snap-indicator]")).toBeNull();
    await waitFor(() => expect(parseTranslate(hud)).toEqual({ x: 356, y: 300 }));
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: 366, clientY: 310 });

    await waitFor(() => expect(hud).toHaveAttribute("data-hud-anchor", "free"));
    expect(hud).not.toHaveAttribute("data-hud-dragging");
    expect(hud).not.toHaveAttribute("data-hud-corner");
    expect(hud).not.toHaveAttribute("data-hud-edge");
    expect(getPerfPrefs().hudPlacement).toEqual({ kind: "free", rx: 0.5, ry: 0.5 });
    expect(JSON.parse((localStorage.getItem(PERF_PREFS_STORAGE_KEY) ?? "{}")).hudPlacement).toEqual({
      kind: "free",
      rx: 0.5,
      ry: 0.5,
    });

    // 拖到顶部中央边缘（距 top 12px ≤ 20px）：显示 top 指示线并持久化 edge ratio=0.5
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 366, clientY: 310 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 366, clientY: 35 });
    expect(hud.querySelector('[data-hud-snap-indicator="top"]')).not.toBeNull();
    expect(hud.querySelector('[data-hud-snap-indicator="left"]')).toBeNull();
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: 366, clientY: 35 });

    await waitFor(() => {
      expect(hud).toHaveAttribute("data-hud-anchor", "edge");
      expect(hud).toHaveAttribute("data-hud-edge", "top");
    });
    expect(getPerfPrefs().hudPlacement).toEqual({ kind: "edge", edge: "top", ratio: 0.5 });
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
