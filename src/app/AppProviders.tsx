import { useState, type ReactNode } from "react";
import { ThemeProvider } from "../theme/ThemeProvider";
import { I18nProvider } from "../i18n/I18nProvider";
import { AccessProvider, type FactSource } from "../access";
import { FactoryNoticeProvider } from "../modules/identity/FactoryNotice";
import type { FactorySource } from "../modules/identity/factory";
import { TooltipProvider } from "../components/base/Tooltip";
import { ToastProvider } from "../components/base/ToastProvider";
import { SettingsProvider, createFakeSettingSource, useSettingValue, type SettingSource } from "../settings";
import { SETTING_HINTS } from "../modules/registry";
import type { ThemeName } from "../theme/theme";
import type { Locale } from "../i18n/locale";

function TooltipFromSettings({ children }: { children: ReactNode }) {
  return <TooltipProvider delayDuration={useSettingValue("ui.tooltip_delay_ms", 300)}>{children}</TooltipProvider>;
}

/**
 * 全局 Provider 的唯一组合点；测试用同一个组合。
 * 后端 setting.* 落地前，设置数据源默认是内存假数据源（演示用）；CTL 实现就绪后在这里换成它。
 */
export function AppProviders({ children, theme, locale, settingSource, accessSource, factorySource, storage }: { children: ReactNode; accessSource: FactSource; factorySource: FactorySource; theme?: ThemeName; locale?: Locale; settingSource?: SettingSource; storage?: Storage }) {
  const [source] = useState(() => settingSource ?? createFakeSettingSource());
  return (
    <SettingsProvider source={source} hints={SETTING_HINTS} storage={storage}>
      <ThemeProvider forced={theme}>
        <I18nProvider forced={locale}>
          <AccessProvider source={accessSource}>
            <FactoryNoticeProvider source={factorySource}>
              <TooltipFromSettings>
                <ToastProvider>{children}</ToastProvider>
              </TooltipFromSettings>
            </FactoryNoticeProvider>
          </AccessProvider>
        </I18nProvider>
      </ThemeProvider>
    </SettingsProvider>
  );
}
