import { useState, type ReactNode } from "react";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { AppClientProvider, createAppQueryClient } from "../api";
import { AppSourcesContext } from "./sources-context";
import { NodeScopeProvider } from "../node-scope";
import { EventQueryBridge } from "../events/query-bridge";
import { MotionProvider } from "../motion";
import { ThemeProvider } from "../theme/ThemeProvider";
import { AppearanceEffects } from "../theme/AppearanceEffects";
import { I18nProvider } from "../i18n/I18nProvider";
import { AccessProvider } from "../access";
import { TemplateNoticeProvider } from "../modules/identity/TemplateNotice";
import { InboxProvider } from "../modules/notifications/InboxProvider";
import { SessionContext } from "../session";
import { EventStreamContext } from "../events";
import { TooltipProvider } from "../components/base/Tooltip";
import { ToastProvider } from "../components/base/ToastProvider";
import { ShortcutProvider } from "../primitive/keyboard";
import { SettingsProvider, useSettingValue } from "../settings";
import { SETTING_HINTS } from "../modules/registry";
import type { ThemeName } from "../theme/theme";
import type { Locale } from "../i18n/locale";
import type { AppSources } from "./sources";
import { ContractGate } from "./ContractGate";

function TooltipFromSettings({ children }: { children: ReactNode }) {
  return <TooltipProvider delayDuration={useSettingValue("ui.tooltip_delay_ms", 300)}>{children}</TooltipProvider>;
}

/** 全局 Provider 的唯一组合点；测试用同一个组合，只是数据源换成替身。 */
export function AppProviders({ children, sources, theme, locale, storage, queryClient: providedQueryClient }: { children: ReactNode; sources: AppSources; theme?: ThemeName; locale?: Locale; storage?: Storage; queryClient?: QueryClient }) {
  const [s] = useState(sources);
  const [queryClient] = useState(() => providedQueryClient ?? createAppQueryClient());
  return (
    <ContractGate guard={s.contract} locale={locale} theme={theme}>
      <QueryClientProvider client={queryClient}>
        <AppSourcesContext.Provider value={s}>
        <SettingsProvider source={s.settings} hints={SETTING_HINTS} storage={storage}>
          <MotionProvider>
            <ThemeProvider forced={theme}>
            <AppearanceEffects />
            <I18nProvider forced={locale}>
              <SessionContext.Provider value={s.session}>
                <EventStreamContext.Provider value={s.events}>
                  <EventQueryBridge />
                  <NodeScopeProvider store={s.nodeScope}>
                    <AppClientProvider client={s.client}>
                      <AccessProvider store={s.access}>
                        <TemplateNoticeProvider source={s.template}>
                          <InboxProvider source={s.notifications}>
                            <ShortcutProvider>
                              <TooltipFromSettings>
                                <ToastProvider>{children}</ToastProvider>
                              </TooltipFromSettings>
                            </ShortcutProvider>
                          </InboxProvider>
                        </TemplateNoticeProvider>
                      </AccessProvider>
                    </AppClientProvider>
                  </NodeScopeProvider>
                </EventStreamContext.Provider>
              </SessionContext.Provider>
            </I18nProvider>
            </ThemeProvider>
          </MotionProvider>
        </SettingsProvider>
        </AppSourcesContext.Provider>
      </QueryClientProvider>
    </ContractGate>
  );
}
