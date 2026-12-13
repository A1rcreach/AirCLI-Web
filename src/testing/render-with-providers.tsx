import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { AppProviders } from "../app/AppProviders";
import { createTestRouterElement } from "../routing/testing";
import type { SettingSource } from "../settings";

/** 组件测试统一入口：与线上相同的 Provider 组合，固定中文与深色；路由用内存 history（经 src/routing/testing）。 */
export async function renderWithProviders(ui: ReactElement, { route = "/", settingSource }: { route?: string; settingSource?: SettingSource } = {}) {
  const routed = await createTestRouterElement(ui, route);
  return render(
    <AppProviders theme="dark" locale="zh-CN" settingSource={settingSource} storage={memoryStorage()}>
      {routed}
    </AppProviders>,
  );
}

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), clear: () => m.clear(), key: () => null, get length() { return m.size; } };
}
