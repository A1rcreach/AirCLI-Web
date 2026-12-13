import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { AppProviders } from "../app/AppProviders";
import { createTestRouterElement } from "../routing/testing";
import type { SettingSource } from "../settings";
import type { FactSource } from "../access";
import { createTestFactSource, verdict } from "../access/testing";
import { MODULES } from "../modules/registry";

/** 组件测试统一入口：与线上相同的 Provider 组合，固定中文与深色；路由用内存 history（经 src/routing/testing）。 */
export async function renderWithProviders(ui: ReactElement, { route = "/", settingSource, accessSource }: { route?: string; settingSource?: SettingSource; accessSource?: FactSource } = {}) {
  const routed = await createTestRouterElement(ui, route);
  return render(
    <AppProviders theme="dark" locale="zh-CN" settingSource={settingSource} accessSource={accessSource ?? allowModules()} storage={memoryStorage()}>
      {routed}
    </AppProviders>,
  );
}

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), clear: () => m.clear(), key: () => null, get length() { return m.size; } };
}

/** 默认权限替身：所有模块的读 op 都允许 */
function allowModules() {
  return createTestFactSource({ ops: Object.fromEntries(MODULES.flatMap((m) => (m.requires ? [[m.requires, verdict(true)]] : []))) });
}
