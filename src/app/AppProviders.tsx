import type { ReactNode } from "react";
import { ThemeProvider } from "../theme/ThemeProvider";
import { I18nProvider } from "../i18n/I18nProvider";
import { AccessProvider } from "../access/AccessProvider";
import { TooltipProvider } from "../components/base/Tooltip";
import { ToastProvider } from "../components/base/ToastProvider";
import type { ThemeName } from "../theme/theme";
import type { Locale } from "../i18n/locale";

/** 全局 Provider 的唯一组合点；测试用同一个组合，保证与线上一致。 */
export function AppProviders({ children, theme, locale }: { children: ReactNode; theme?: ThemeName; locale?: Locale }) {
  return (
    <ThemeProvider initial={theme}>
      <I18nProvider initial={locale}>
        <AccessProvider>
          <TooltipProvider delayDuration={300}>
            <ToastProvider>{children}</ToastProvider>
          </TooltipProvider>
        </AccessProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
