import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../testing/render-with-providers";
import { testCatalog, createTestSettingSource } from "./testing";
import { resolveSetting, validateSetting } from "./resolve";
import { SettingsStore } from "./store";
import { SETTINGS_CACHE_KEY } from "./cache";
import { SettingsPanel } from "./SettingsPanel";
import { checkHintsAgainstCatalog, controlFor, indexHints } from "./hints";
import { AWAITING_SETTING_KEYS, SETTING_KEYS } from "./catalog";
import { themeFromSetting } from "../theme/theme";

const catalog = testCatalog();
const desc = (key: string) => {
  const d = catalog.items.find((i) => i.key === key);
  if (!d) throw new Error(key);
  return d;
};

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), clear: () => m.clear(), key: () => null, get length() { return m.size; } };
}

describe("键表与后端目录", () => {
  it("等后端声明的键不在已声明的键里；提示登记了它们时不报错，登记了别的目录外键才报错", () => {
    expect(AWAITING_SETTING_KEYS.filter((k) => (SETTING_KEYS as readonly string[]).includes(k))).toEqual([]);
    const items = catalog.items.filter((d) => !(AWAITING_SETTING_KEYS as readonly string[]).includes(d.key));
    const awaiting = indexHints([[{ key: "ui.confirm_method", control: "segmented" }, { key: "plugin.rules", control: "rules" }]]);
    expect(() => checkHintsAgainstCatalog(awaiting, items, true)).not.toThrow();
    expect(() => checkHintsAgainstCatalog(indexHints([[{ key: "ui.theme" }]]), [], true)).toThrow(/ui.theme/);
  });
  it("ui.theme = system 跟随系统的深浅色偏好", () => {
    expect(themeFromSetting("system", true)).toBe("dark");
    expect(themeFromSetting("system", false)).toBe("light");
    expect(themeFromSetting("glass", false)).toBe("glass");
  });
});

describe("取值顺序", () => {
  it("锁定 > 用户值 > 默认值；下限抬高但不改写用户值", () => {
    const hold = desc("ui.confirm_hold_ms");
    expect(resolveSetting(hold, {})).toMatchObject({ value: 1200, origin: "default" });
    expect(resolveSetting(hold, { user: 900 })).toMatchObject({ value: 900, origin: "user" });
    expect(resolveSetting(hold, { user: 900, policy: { floor: 1500, updatedBy: "admin", updatedAt: 0 } })).toMatchObject({ value: 1500, origin: "floor", raisedFrom: 900 });
    expect(resolveSetting(hold, { user: 900, policy: { lock: 2000, updatedBy: "admin", updatedAt: 0 } })).toMatchObject({ value: 2000, origin: "policy", locked: true });
    expect(resolveSetting(desc("cert.notice_days"), { system: 30 })).toMatchObject({ value: 30, origin: "system" });
  });
  it("范围、步长、下限校验", () => {
    const hold = desc("ui.confirm_hold_ms");
    expect(validateSetting(hold, 1250)).toBe("range");
    expect(validateSetting(hold, 700)).toBe("range");
    expect(validateSetting(hold, 1000, { floor: 1500, updatedBy: "a", updatedAt: 0 })).toBe("floor");
    expect(validateSetting(hold, 1300)).toBeUndefined();
  });
  it("目录覆盖键名表的全部键，没有提示时按类型选控件", () => {
    expect(catalog.items.map((d) => d.key).sort()).toEqual([...SETTING_KEYS, ...AWAITING_SETTING_KEYS].sort());
    expect(controlFor(desc("ui.density"), undefined)).toBe("segmented");
    expect(controlFor(desc("notify.toast_min_severity"), undefined)).toBe("segmented");
    expect(controlFor(desc("plugin.allow_forms"), undefined)).toBe("switch");
  });
  it("提示重复登记或登记目录里没有的键时报错", () => {
    expect(() => indexHints([[{ key: "ui.theme" }], [{ key: "ui.theme" }]])).toThrow(/重复/);
    expect(() => checkHintsAgainstCatalog(new Map([["ui.theme", { key: "ui.theme" }]]), [], true)).toThrow(/没有的键/);
  });
});

describe("SettingsStore", () => {
  it("先渲染缓存，再以服务端为准整体替换", async () => {
    const storage = memoryStorage();
    storage.setItem(SETTINGS_CACHE_KEY, JSON.stringify({ catalog, snapshot: { account: "zhu", catalogDigest: catalog.digest, revision: 9, values: { "ui.theme": "light" }, policies: {}, systemValues: {} } }));
    const store = new SettingsStore(createTestSettingSource(), storage);
    expect(store.getState().status).toBe("cached");
    expect(store.resolve("ui.theme")?.value).toBe("light");
    await store.reconcile();
    expect(store.getState().status).toBe("live");
    expect(store.resolve("ui.theme")?.value).toBe("dark");
  });
  it("修改失败回滚；离线时保留缓存", async () => {
    const store = new SettingsStore(createTestSettingSource({ policies: { "ui.confirm_hold_ms": { floor: 1500, updatedBy: "admin", updatedAt: 0 } } }), memoryStorage());
    await store.reconcile();
    await expect(store.set("ui.confirm_hold_ms", 1000)).rejects.toThrow();
    expect(store.resolve("ui.confirm_hold_ms")?.value).toBe(1500);
    await store.set("ui.confirm_hold_ms", 2000);
    expect(store.resolve("ui.confirm_hold_ms")).toMatchObject({ value: 2000, origin: "user" });
    const offline = new SettingsStore(createTestSettingSource({ offline: true }), memoryStorage());
    await offline.reconcile();
    expect(offline.getState().status).toBe("offline");
  });
  it("非管理员拿不到非 Public 的系统值，也不能改", async () => {
    const source = createTestSettingSource({ admin: false });
    await expect(source.setSystem("plugin.allow_popups", false)).rejects.toThrow(/setting.system.set/);
  });
});

describe("SettingsPanel", () => {
  it("按类别聚合渲染；锁定项带原因；个人项立即保存", async () => {
    const source = createTestSettingSource({ policies: { "ui.time_zone": { lock: "UTC", updatedBy: "admin", updatedAt: 1_765_621_200 } } });
    await renderWithProviders(<SettingsPanel category="locale" scope="user" />, { route: "/settings/locale", settingSource: source });
    expect(await screen.findByRole("heading", { name: "语言与时间" })).toBeInTheDocument();
    expect(screen.getByLabelText(/管理员策略已锁定为 UTC/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "iso" }));
    await waitFor(() => expect(screen.getByRole("radio", { name: "iso" })).toHaveAttribute("aria-checked", "true"));
    expect((await source.show()).values["ui.time_format"]).toBe("iso");
    expect(screen.getByRole("link", { name: "登录与令牌" })).toHaveAttribute("href", "/settings/security?scope=system");
  });
});
