import { useLayoutEffect, useMemo, type ReactNode } from "react";
import { useSetSetting, useSettingValue } from "../settings";
import { applyTheme, themeFromSetting, type ThemeName } from "./theme";
import { ThemeContext } from "./theme-context";

/** 主题状态来自配置项 ui.theme（服务端同步、本地缓存由设置模块负责）；forced 只给测试固定主题。 */
export function ThemeProvider({ children, forced }: { children: ReactNode; forced?: ThemeName }) {
  const setting = useSettingValue("ui.theme", "dark");
  const setSetting = useSetSetting();
  const prefersDark = globalThis.matchMedia?.("(prefers-color-scheme: dark)").matches ?? true;
  const theme = forced ?? themeFromSetting(String(setting), prefersDark);

  useLayoutEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const value = useMemo(
    () => ({ theme, setTheme: (next: ThemeName) => void setSetting("ui.theme", next).catch(() => undefined) }),
    [theme, setSetting],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
