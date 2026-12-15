import { useLayoutEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { useSetSetting, useSettingValue } from "../settings";
import { applyTheme, themeFromSetting, type ThemeName } from "./theme";
import { ThemeContext } from "./theme-context";

const DARK_QUERY = "(prefers-color-scheme: dark)";

function subscribeDark(listener: () => void): () => void {
  const query = globalThis.matchMedia?.(DARK_QUERY);
  query?.addEventListener("change", listener);
  return () => query?.removeEventListener("change", listener);
}

/** 系统偏好是深色（取不到偏好时按深色，与默认主题一致）。 */
const systemPrefersDark = (): boolean => globalThis.matchMedia?.(DARK_QUERY).matches ?? true;

/**
 * 主题状态来自配置项 ui.theme（服务端同步、本地缓存由设置模块负责）：取值 system / dark / light / glass，
 * system 跟随系统的深浅色偏好；forced 只给测试固定主题。
 */
export function ThemeProvider({ children, forced }: { children: ReactNode; forced?: ThemeName }) {
  const setting = String(useSettingValue("ui.theme", "dark"));
  const setSetting = useSetSetting();
  const dark = useSyncExternalStore(subscribeDark, systemPrefersDark);
  const theme = forced ?? themeFromSetting(setting, dark);

  useLayoutEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const value = useMemo(
    () => ({ theme, setTheme: (next: ThemeName) => void setSetting("ui.theme", next).catch(() => undefined) }),
    [theme, setSetting],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
