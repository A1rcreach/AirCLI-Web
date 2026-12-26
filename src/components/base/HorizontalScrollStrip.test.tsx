import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { HorizontalScrollStrip } from "./HorizontalScrollStrip";

function mockScrollMetrics(
  el: HTMLElement,
  metrics: { scrollWidth: number; clientWidth: number; scrollLeft: number },
) {
  let scrollLeftVal = metrics.scrollLeft;
  Object.defineProperty(el, "scrollWidth", { configurable: true, get: () => metrics.scrollWidth });
  Object.defineProperty(el, "clientWidth", { configurable: true, get: () => metrics.clientWidth });
  Object.defineProperty(el, "scrollLeft", {
    configurable: true,
    get: () => scrollLeftVal,
    set: (v: number) => {
      scrollLeftVal = Math.max(0, Math.min(metrics.scrollWidth - metrics.clientWidth, v));
    },
  });
}

describe("HorizontalScrollStrip", () => {
  it("根据滚动边界动态更新 data-fade-left / data-fade-right 并支持滚轮横向映射", () => {
    const { container } = render(
      <HorizontalScrollStrip testId="strip" ariaLabel="地区列表">
        <button type="button">东京</button>
        <button type="button">新加坡</button>
        <button type="button">法兰克福</button>
      </HorizontalScrollStrip>,
    );

    const track = container.querySelector('[data-part="horizontal-scroll-track"]') as HTMLElement;
    mockScrollMetrics(track, { scrollWidth: 400, clientWidth: 160, scrollLeft: 0 });
    fireEvent.scroll(track);

    // 起点：仅右侧渐隐
    expect(track).toHaveAttribute("data-fade-left", "false");
    expect(track).toHaveAttribute("data-fade-right", "true");

    // 滚轮垂直 deltaY 映射为横向 scrollLeft
    fireEvent.wheel(track, { deltaY: 100, deltaX: 0 });
    expect(track.scrollLeft).toBe(100);
    expect(track).toHaveAttribute("data-fade-left", "true");
    expect(track).toHaveAttribute("data-fade-right", "true");

    // 滚至最右端：仅左侧渐隐
    track.scrollLeft = 240;
    fireEvent.scroll(track);
    expect(track).toHaveAttribute("data-fade-left", "true");
    expect(track).toHaveAttribute("data-fade-right", "false");
  });

  it("拖拽超过 6px 触发横向滑动并抑制误点击，小于 6px 正常放行点击", () => {
    const onItemClick = vi.fn();
    const { container } = render(
      <HorizontalScrollStrip testId="strip">
        <button type="button" onClick={onItemClick}>
          东京
        </button>
      </HorizontalScrollStrip>,
    );

    const track = container.querySelector('[data-part="horizontal-scroll-track"]') as HTMLElement;
    mockScrollMetrics(track, { scrollWidth: 400, clientWidth: 160, scrollLeft: 50 });
    fireEvent.scroll(track);

    const btn = screen.getByRole("button", { name: "东京" });

    // 普通轻点（移动 < 6px）正常触发点击
    fireEvent.pointerDown(track, { button: 0, pointerId: 1, clientX: 100 });
    fireEvent.pointerMove(track, { pointerId: 1, clientX: 102 });
    fireEvent.pointerUp(track, { pointerId: 1, clientX: 102 });
    fireEvent.click(btn);
    expect(onItemClick).toHaveBeenCalledTimes(1);

    // 横向拖拽（移动 30px >= 6px）滚动轨道并抑制紧随的 click
    fireEvent.pointerDown(track, { button: 0, pointerId: 2, clientX: 100 });
    fireEvent.pointerMove(track, { pointerId: 2, clientX: 70 });
    expect(track.scrollLeft).toBe(80);
    fireEvent.pointerUp(track, { pointerId: 2, clientX: 70 });
    fireEvent.click(btn);
    expect(onItemClick).toHaveBeenCalledTimes(1);
  });

  it("拖拽松手若未紧随 click，下一轮 tick 自动复位抑制；滑到边界后不再拦截页面垂直滚轮", async () => {
    const onItemClick = vi.fn();
    const { container } = render(
      <HorizontalScrollStrip>
        <button type="button" onClick={onItemClick}>东京</button>
      </HorizontalScrollStrip>,
    );
    const track = container.querySelector('[data-part="horizontal-scroll-track"]') as HTMLElement;
    mockScrollMetrics(track, { scrollWidth: 400, clientWidth: 160, scrollLeft: 240 });
    fireEvent.scroll(track);

    // 已经滚到最右边界，继续向下滚轮不拦截页面滚动
    const wheelAtEnd = new WheelEvent("wheel", { deltaY: 60, deltaX: 0, cancelable: true });
    track.dispatchEvent(wheelAtEnd);
    expect(wheelAtEnd.defaultPrevented).toBe(false);

    // 拖拽后指针在外部松手（没有派发紧随的 click），下一轮 macrotask 自动复位
    fireEvent.pointerDown(track, { button: 0, pointerId: 9, clientX: 100 });
    fireEvent.pointerMove(track, { pointerId: 9, clientX: 60 });
    fireEvent.pointerUp(track, { pointerId: 9, clientX: 60 });

    await new Promise((r) => setTimeout(r, 10));
    fireEvent.click(screen.getByRole("button", { name: "东京" }));
    expect(onItemClick).toHaveBeenCalledTimes(1);
  });
});
