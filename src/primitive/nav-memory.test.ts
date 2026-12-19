import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PINNED_MAX,
  PINNED_STORAGE_KEY,
  RECENT_MAX,
  RECENT_STORAGE_KEY,
  isPathPinned,
  readPinned,
  readRecent,
  recordRecent,
  resetNavMemory,
  togglePin,
  unpinPath,
} from "./nav-memory";

describe("nav-memory", () => {
  beforeEach(() => {
    localStorage.clear();
    resetNavMemory();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    resetNavMemory();
  });

  it("固定收藏支持新增、去重、上限裁剪、取消固定与持久化", () => {
    expect(readPinned()).toEqual([]);

    expect(togglePin({ path: "/hosts/local/services/nginx/", label: "nginx", moduleId: "services", kind: "service" })).toBe(true);
    expect(isPathPinned("/hosts/local/services/nginx")).toBe(true);
    expect(readPinned()[0]?.path).toBe("/hosts/local/services/nginx");

    const raw = localStorage.getItem(PINNED_STORAGE_KEY);
    expect(raw).toContain("/hosts/local/services/nginx");
    resetNavMemory();
    expect(readPinned().map((e) => e.path)).toEqual(["/hosts/local/services/nginx"]);

    expect(togglePin({ path: "/hosts/local/services/nginx", label: "nginx" })).toBe(false);
    expect(isPathPinned("/hosts/local/services/nginx")).toBe(false);
    expect(readPinned()).toEqual([]);

    for (let i = 0; i < PINNED_MAX + 3; i++) {
      togglePin({ path: `/hosts/local/services/s-${i}`, label: `s-${i}` });
    }
    expect(readPinned()).toHaveLength(PINNED_MAX);
    unpinPath(`/hosts/local/services/s-${PINNED_MAX + 2}`);
    expect(readPinned()).toHaveLength(PINNED_MAX - 1);
  });

  it("最近访问自动去重、置顶并限制最大条数", () => {
    for (let i = 1; i <= RECENT_MAX + 2; i++) {
      recordRecent({ path: `/hosts/n-${i}`, label: `n-${i}`, moduleId: "nodes", kind: "host" });
    }
    const list = readRecent();
    expect(list).toHaveLength(RECENT_MAX);
    expect(list[0]?.path).toBe(`/hosts/n-${RECENT_MAX + 2}`);

    recordRecent({ path: "/hosts/n-3", label: "n-3", moduleId: "nodes", kind: "host" });
    const updated = readRecent();
    expect(updated).toHaveLength(RECENT_MAX);
    expect(updated[0]?.path).toBe("/hosts/n-3");
    expect(updated.filter((e) => e.path === "/hosts/n-3")).toHaveLength(1);
    expect(localStorage.getItem(RECENT_STORAGE_KEY)).toContain("/hosts/n-3");
  });

  it("localStorage 抛错时安全降级为内存态且绝不抛异常", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });

    expect(() => togglePin({ path: "/hosts/local/sites/certificates", label: "证书" })).not.toThrow();
    expect(readPinned().map((e) => e.path)).toEqual(["/hosts/local/sites/certificates"]);
    expect(() => recordRecent({ path: "/governance/audit", label: "审计日志" })).not.toThrow();
    expect(readRecent().map((e) => e.path)).toEqual(["/governance/audit"]);
  });
});
