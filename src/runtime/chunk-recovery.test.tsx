import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  attemptChunkReload,
  ChunkErrorBoundary,
  DEFAULT_CHUNK_RELOAD_COOLDOWN_MS,
  installChunkRecovery,
  isChunkLoadError,
} from "./chunk-recovery";

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe("runtime/chunk-recovery", () => {
  it("准确识别常见动态导入失效错误", () => {
    expect(isChunkLoadError(new TypeError("Failed to fetch dynamically imported module: https://x/assets/WorldOpticalGlobe-abc.js"))).toBe(true);
    expect(isChunkLoadError(new Error("Importing a module script failed."))).toBe(true);
    expect(isChunkLoadError(new Error("Loading chunk 42 failed."))).toBe(true);
    expect(isChunkLoadError(new Error("Loading CSS chunk app-123 failed."))).toBe(true);
    expect(isChunkLoadError(Object.assign(new Error("boom"), { name: "ChunkLoadError" }))).toBe(true);
    expect(isChunkLoadError(new Error("ordinary runtime error"))).toBe(false);
  });

  it("vite:preloadError 首次触发阻止默认冒泡并重载，60 秒内二次触发防死循环拦截", () => {
    let clock = 1_000_000;
    const storage = createMemoryStorage();
    const reload = vi.fn();

    const uninstall = installChunkRecovery({
      cooldownMs: DEFAULT_CHUNK_RELOAD_COOLDOWN_MS,
      now: () => clock,
      getPathname: () => "/overview",
      getStorage: () => storage,
      reload,
    });

    try {
      const first = new Event("vite:preloadError", { cancelable: true });
      window.dispatchEvent(first);
      expect(first.defaultPrevented).toBe(true);
      expect(reload).toHaveBeenCalledTimes(1);

      // 30 秒内再次触发：防死循环拦截，不再重载
      clock += 30_000;
      const second = new Event("vite:preloadError", { cancelable: true });
      window.dispatchEvent(second);
      expect(second.defaultPrevented).toBe(true);
      expect(reload).toHaveBeenCalledTimes(1);

      // 超过 60 秒后允许再次自愈
      clock += 35_000;
      const third = new Event("vite:preloadError", { cancelable: true });
      window.dispatchEvent(third);
      expect(reload).toHaveBeenCalledTimes(2);
    } finally {
      uninstall();
    }
  });

  it("sessionStorage 抛出 SecurityError 时安全降级不盲目重载", () => {
    const reload = vi.fn();
    const blocked = attemptChunkReload({
      getStorage: () => {
        throw new DOMException("Storage disabled", "SecurityError");
      },
      reload,
    });
    expect(blocked).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("ChunkErrorBoundary 捕获 chunk 失效并渲染降级 UI 与重载动作", async () => {
    const user = userEvent.setup();
    const reload = vi.fn();
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    function BrokenChunk(): never {
      throw new TypeError("Failed to fetch dynamically imported module: /assets/WorldOpticalGlobe-old.js");
    }

    try {
      render(
        <ChunkErrorBoundary
          reload={reload}
          fallback={({ isChunkError, reload: doReload }) => (
            <div>
              <span>{isChunkError ? "模块已更新" : "未知错误"}</span>
              <button type="button" onClick={doReload}>
                重新加载最新界面
              </button>
            </div>
          )}
        >
          <BrokenChunk />
        </ChunkErrorBoundary>,
      );

      expect(screen.getByText("模块已更新")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "重新加载最新界面" }));
      expect(reload).toHaveBeenCalledTimes(1);
    } finally {
      errSpy.mockRestore();
    }
  });
});
