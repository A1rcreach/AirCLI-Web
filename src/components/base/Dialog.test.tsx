import { afterEach, describe, expect, it, vi } from "vitest";
import { act, screen } from "@testing-library/react";
import { renderWithProviders } from "../../testing/render-with-providers";
import { BREAKPOINTS } from "../../primitive/viewport";
import { Dialog, DialogContent } from "./Dialog";

describe("Dialog 响应式断点同步", () => {
  const origMatchMedia = window.matchMedia;

  afterEach(() => {
    Object.defineProperty(window, "matchMedia", { writable: true, configurable: true, value: origMatchMedia });
  });

  it("打开状态下跨 640px 断点实时同步 narrow 状态，不再卡在挂载快照", async () => {
    let narrow = false;
    const listeners = new Set<() => void>();
    const matchMedia = vi.fn((query: string) => {
      const isNarrowQuery = query === `(max-width: ${BREAKPOINTS.narrow - 1}px)`;
      return {
        get matches() {
          return isNarrowQuery ? narrow : false;
        },
        media: query,
        addEventListener: (_event: string, cb: () => void) => {
          if (isNarrowQuery) listeners.add(cb);
        },
        removeEventListener: (_event: string, cb: () => void) => {
          if (isNarrowQuery) listeners.delete(cb);
        },
      } as unknown as MediaQueryList;
    });
    Object.defineProperty(window, "matchMedia", { writable: true, configurable: true, value: matchMedia });

    await renderWithProviders(
      <Dialog open>
        <DialogContent title="响应式弹窗">
          <p>弹窗内容</p>
        </DialogContent>
      </Dialog>,
    );

    const dialog = screen.getByRole("dialog", { name: "响应式弹窗" });
    expect(dialog).not.toHaveAttribute("data-narrow", "true");

    act(() => {
      narrow = true;
      for (const cb of listeners) cb();
    });
    expect(dialog).toHaveAttribute("data-narrow", "true");

    act(() => {
      narrow = false;
      for (const cb of listeners) cb();
    });
    expect(dialog).not.toHaveAttribute("data-narrow", "true");
  });
});
