import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { BREAKPOINTS } from "../primitive/viewport";
import { useNarrowViewport } from "./viewport";

function Probe() {
  const narrow = useNarrowViewport();
  return <span data-testid="narrow">{String(narrow)}</span>;
}

describe("primitive/viewport useNarrowViewport", () => {
  const origMatchMedia = window.matchMedia;

  afterEach(() => {
    Object.defineProperty(window, "matchMedia", { writable: true, configurable: true, value: origMatchMedia });
  });

  it("通过 matchMedia 订阅窄屏断点，仅在跨越 640px 断点时更新", () => {
    let matches = false;
    const listeners = new Set<() => void>();
    const matchMedia = vi.fn((query: string) => {
      expect(query).toBe(`(max-width: ${BREAKPOINTS.narrow - 1}px)`);
      return {
        get matches() {
          return matches;
        },
        media: query,
        addEventListener: (_event: string, cb: () => void) => listeners.add(cb),
        removeEventListener: (_event: string, cb: () => void) => listeners.delete(cb),
      } as unknown as MediaQueryList;
    });
    Object.defineProperty(window, "matchMedia", { writable: true, configurable: true, value: matchMedia });

    const { unmount } = render(<Probe />);
    expect(screen.getByTestId("narrow")).toHaveTextContent("false");

    act(() => {
      matches = true;
      for (const cb of listeners) cb();
    });
    expect(screen.getByTestId("narrow")).toHaveTextContent("true");

    act(() => {
      matches = false;
      for (const cb of listeners) cb();
    });
    expect(screen.getByTestId("narrow")).toHaveTextContent("false");

    unmount();
    expect(listeners.size).toBe(0);
  });

  it("无 matchMedia 的测试环境下优雅回退到 innerWidth 判断", () => {
    Object.defineProperty(window, "matchMedia", { writable: true, configurable: true, value: undefined });
    Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: 480 });

    render(<Probe />);
    expect(screen.getByTestId("narrow")).toHaveTextContent("true");
  });
});
