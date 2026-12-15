import { useState, type ReactNode } from "react";
import { ThemeProvider } from "../theme/ThemeProvider";
import { I18nProvider } from "../i18n/I18nProvider";
import { AccessProvider } from "../access";
import { FactoryNoticeProvider } from "../modules/identity/FactoryNotice";
import { InboxProvider } from "../modules/notifications/InboxProvider";
import { PluginSourceContext } from "../modules/plugins/plugin-source-context";
import { SessionContext } from "../session";
import { TooltipProvider } from "../components/base/Tooltip";
import { ToastProvider } from "../components/base/ToastProvider";
import { ShortcutProvider } from "../primitive/keyboard";
import { SettingsProvider, useSettingValue } from "../settings";
import { SETTING_HINTS } from "../modules/registry";
import type { ThemeName } from "../theme/theme";
import type { Locale } from "../i18n/locale";
import type { AppSources } from "./sources";

function TooltipFromSettings({ children }: { children: ReactNode }) {
  return <TooltipProvider delayDuration={useSettingValue("ui.tooltip_delay_ms", 300)}>{children}</TooltipProvider>;
}

/** 全局 Provider 的唯一组合点；测试用同一个组合，只是数据源换成替身。 */
export function AppProviders({ children, sources, theme, locale, storage }: { children: ReactNode; sources: AppSources; theme?: ThemeName; locale?: Locale; storage?: Storage }) {
  const [s] = useState(sources);
  return (
    <SettingsProvider source={s.settings} hints={SETTING_HINTS} storage={storage}>
      <ThemeProvider forced={theme}>
        <I18nProvider forced={locale}>
          <SessionContext.Provider value={s.session}>
            <AccessProvider store={s.access}>
              <FactoryNoticeProvider source={s.factory}>
                <InboxProvider source={s.notifications}>
                  <PluginSourceContext.Provider value={s.plugins}>
                    <ShortcutProvider>
                      <TooltipFromSettings>
                        <ToastProvider>{children}</ToastProvider>
                      </TooltipFromSettings>
                    </ShortcutProvider>
                  </PluginSourceContext.Provider>
                </InboxProvider>
              </FactoryNoticeProvider>
            </AccessProvider>
          </SessionContext.Provider>
        </I18nProvider>
      </ThemeProvider>
    </SettingsProvider>
  );
}
