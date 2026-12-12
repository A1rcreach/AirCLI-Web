import { useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { applyTheme, readStoredTheme, THEME_STORAGE_KEY, type ThemeName } from "./theme";
import { ThemeContext } from "./theme-context";

export function ThemeProvider({ children, initial }: { children: ReactNode; initial?: ThemeName }) {
  const [theme, setThemeState] = useState<ThemeName>(() => initial ?? readStoredTheme(globalThis.localStorage));

  useLayoutEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const value = useMemo(
    () => ({
      theme,
      setTheme: (next: ThemeName) => {
        globalThis.localStorage?.setItem(THEME_STORAGE_KEY, next);
        setThemeState(next);
      },
    }),
    [theme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
