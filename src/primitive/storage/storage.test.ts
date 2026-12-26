import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { STORAGE_KEYS, createStorageFamily, createStorageStore, flagCodec, jsonCodec, splitSizeKey } from "./index";
import { useStorageValue } from "../../runtime/storage";

interface Prefs {
  count: number;
  label: string;
}

const FALLBACK: Prefs = { count: 0, label: "默认" };

function prefsStore(key = STORAGE_KEYS.dashboardPrefs) {
  return createStorageStore<Prefs>({
    key,
    fallback: FALLBACK,
    codec: jsonCodec<Prefs>({
      validate: (v) => {
        if (!v || typeof v !== "object") return undefined;
        const o = v as Partial<Prefs>;
        return typeof o.count === "number" && typeof o.label === "string" ? { count: o.count, label: o.label } : undefined;
      },
    }),
  });
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("统一存储原语：读写", () => {
  it("写入后可读回，并按 JSON 持久化", () => {
    const store = prefsStore();
    expect(store.get()).toBe(FALLBACK);
    store.set({ count: 3, label: "甲" });
    expect(store.get()).toEqual({ count: 3, label: "甲" });
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.dashboardPrefs) ?? "null")).toEqual({ count: 3, label: "甲" });
    store.set((prev) => ({ ...prev, count: prev.count + 1 }));
    expect(store.get().count).toBe(4);
  });

  it("remove 回到默认值并删除键", () => {
    const store = prefsStore();
    store.set({ count: 1, label: "x" });
    store.remove();
    expect(store.get()).toBe(FALLBACK);
    expect(localStorage.getItem(STORAGE_KEYS.dashboardPrefs)).toBeNull();
  });

  it("拒绝非 aircli. 前缀的键", () => {
    expect(() =>
      createStorageStore<boolean>({ key: "other.flag" as never, fallback: false, codec: flagCodec }),
    ).toThrow(/aircli/);
    expect(splitSizeKey("inspector")).toBe("aircli.split.inspector");
  });

  it("get 返回稳定引用，供 useSyncExternalStore 比较", () => {
    const store = prefsStore();
    store.set({ count: 2, label: "y" });
    expect(store.get()).toBe(store.get());
  });
});

describe("统一存储原语：损坏数据回退", () => {
  it("损坏 JSON 回退默认值", () => {
    localStorage.setItem(STORAGE_KEYS.dashboardPrefs, "{not json");
    expect(prefsStore().get()).toBe(FALLBACK);
  });

  it("校验器拒绝的结构回退默认值", () => {
    localStorage.setItem(STORAGE_KEYS.dashboardPrefs, JSON.stringify({ count: "x" }));
    expect(prefsStore().get()).toBe(FALLBACK);
  });

  it("版本不符回退默认值，版本一致时解包 data", () => {
    const v2 = createStorageStore<Prefs>({
      key: STORAGE_KEYS.perfPrefs,
      fallback: FALLBACK,
      codec: jsonCodec<Prefs>({ version: 2 }),
    });
    localStorage.setItem(STORAGE_KEYS.perfPrefs, JSON.stringify({ v: 1, data: { count: 9, label: "旧" } }));
    expect(v2.get()).toBe(FALLBACK);
    v2.set({ count: 5, label: "新" });
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.perfPrefs) ?? "null")).toEqual({ v: 2, data: { count: 5, label: "新" } });
    v2.reload();
    expect(v2.get()).toEqual({ count: 5, label: "新" });
  });

  it("写入失败时退化为内存态且不抛错", () => {
    const store = prefsStore();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    expect(() => store.set({ count: 7, label: "内存" })).not.toThrow();
    expect(store.get()).toEqual({ count: 7, label: "内存" });
  });
});

describe("统一存储原语：通知与跨标签同步", () => {
  it("同页写入通知订阅者，useStorageValue 随之更新", () => {
    const store = prefsStore();
    const listener = vi.fn();
    const off = store.subscribe(listener);
    const { result } = renderHook(() => useStorageValue(store));
    expect(result.current).toBe(FALLBACK);
    act(() => store.set({ count: 1, label: "同页" }));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(result.current).toEqual({ count: 1, label: "同页" });
    off();
  });

  it("其它标签页修改同一键时经 storage 事件同步", () => {
    const store = prefsStore();
    const { result } = renderHook(() => useStorageValue(store));
    localStorage.setItem(STORAGE_KEYS.dashboardPrefs, JSON.stringify({ count: 8, label: "另一标签" }));
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEYS.dashboardPrefs }));
    });
    expect(result.current).toEqual({ count: 8, label: "另一标签" });

    // 其它键的变化不影响本 store
    localStorage.setItem(STORAGE_KEYS.dashboardPrefs, JSON.stringify({ count: 9, label: "无关" }));
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "aircli.unrelated" }));
    });
    expect(result.current).toEqual({ count: 8, label: "另一标签" });

    // 其它标签页清空存储（key === null）
    localStorage.clear();
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: null }));
    });
    expect(result.current).toBe(FALLBACK);
  });

  it("动态键存储族按 id 复用 store", () => {
    const family = createStorageFamily<boolean>({ keyOf: splitSizeKey, fallback: false, codec: flagCodec });
    expect(family("a")).toBe(family("a"));
    family("a").set(true);
    expect(localStorage.getItem("aircli.split.a")).toBe("1");
    expect(family("b").get()).toBe(false);
  });
});
