import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SettingsContext } from "../settings/settings-context";
import type { SettingsStore } from "../settings/store";
import { I18nProvider } from "./I18nProvider";
import { useI18n } from "./i18n-context";
import * as registry from "./catalog-registry";
import { zhCN } from "./messages/zh-CN";
import { en } from "./messages/en";
import type { Messages } from "./locale-types";

function fakeSettingsStore(): SettingsStore {
  const listeners = new Set<() => void>();
  let localeValue = "zh-CN";
  let state = { status: "live" as const, revision: 1, error: null };
  return {
    getState: () => state,
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    resolve: (key: string) =>
      key === "ui.locale"
        ? {
            key,
            value: localeValue,
            source: "account",
            locked: false,
            defaultValue: "auto",
            floor: undefined,
            ceiling: undefined,
          }
        : undefined,
    set: async (key: string, value: unknown) => {
      if (key === "ui.locale" && typeof value === "string") {
        localeValue = value;
        state = { status: "live", revision: state.revision + 1, error: null };
        for (const fn of listeners) fn();
      }
    },
  } as unknown as SettingsStore;
}

function Probe() {
  const { locale, setLocale, t } = useI18n();
  return (
    <div>
      <span data-testid="locale">{locale}</span>
      <span data-testid="label">{t("shell.theme.dark")}</span>
      <button type="button" onClick={() => setLocale("en")}>to-en</button>
      <button type="button" onClick={() => setLocale("zh-CN")}>to-zh</button>
    </div>
  );
}

describe("I18nProvider 快速连切语言竞态守卫", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    registry.installCatalogForTests("zh-CN", zhCN as Messages);
    registry.installCatalogForTests("en", en as Messages);
  });

  it("快切 zh-CN -> en -> zh-CN 时，迟到的 en 词典 Promise 不得覆盖回 en", async () => {
    registry.resetCatalogRegistryForTests();
    registry.installCatalogForTests("zh-CN", zhCN as Messages);

    let resolveSlowEn!: (m: Messages) => void;
    const slowEn = new Promise<Messages>((r) => {
      resolveSlowEn = r;
    });
    vi.spyOn(registry, "ensureCatalog").mockImplementation((loc) => {
      if (loc === "en") return slowEn;
      return Promise.resolve(zhCN as Messages);
    });

    const store = fakeSettingsStore();
    render(
      <SettingsContext.Provider value={{ store, hints: new Map() }}>
        <I18nProvider>
          <Probe />
        </I18nProvider>
      </SettingsContext.Provider>,
    );

    expect(screen.getByTestId("locale").textContent).toBe("zh-CN");

    // 1. 切到 en（此时 en 词典仍在网络慢加载）
    await act(async () => {
      screen.getByText("to-en").click();
    });
    // 2. 紧接着立刻切回 zh-CN
    await act(async () => {
      screen.getByText("to-zh").click();
    });
    // 3. 迟到的 en 词典此时才返回，绝不能把已切回 zh-CN 的状态覆盖成 en
    await act(async () => {
      registry.installCatalogForTests("en", en as Messages);
      resolveSlowEn(en as Messages);
      await slowEn;
    });

    expect(screen.getByTestId("locale").textContent).toBe("zh-CN");
    expect(document.documentElement.lang).toBe("zh-CN");
    expect(screen.getByTestId("label").textContent).toBe(zhCN["shell.theme.dark"]);
  });
});
