import { useState, type ReactNode } from "react";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { AppClientProvider, createAppQueryClient } from "../api";
import { AppSourcesContext } from "./sources-context";
import { NodeScopeProvider } from "../node-scope";
import { MotionProvider } from "../motion/MotionProvider";
import { SoundscapeEffects } from "../primitive/soundscape";
import { StageEffects } from "../theme/StageEffects";
import { PerfHud, PerfProvider } from "../primitive/perf";
import { ThemeProvider } from "../theme/ThemeProvider";
import { AppearanceEffects } from "../theme/AppearanceEffects";
import { I18nProvider } from "../i18n/I18nProvider";
import { clearSessionScopedState, SessionContext, SessionScopeClearContext } from "../session";
import { EventStreamContext } from "../events";
import { TooltipProvider } from "../components/base/Tooltip";
import { ToastProvider } from "../components/base/ToastProvider";
import { ShortcutProvider } from "../primitive/keyboard";
import { CommandBusProvider } from "../primitive/command-bus";
import { SettingsProvider, useSettingValue } from "../settings";
import { SETTING_HINTS } from "../modules/registry";
import type { ThemeName } from "../theme/theme";
import type { Locale } from "../i18n/locale";
import type { AppSources } from "./sources";
import { ContractGate } from "./ContractGate";

function TooltipFromSettings({ children }: { children: ReactNode }) {
  return <TooltipProvider delayDuration={useSettingValue("ui.tooltip_delay_ms", 300)}>{children}</TooltipProvider>;
}

/**
 * 全局公开与基础 Provider 组合点（零鉴权请求）：
 * 主题、语言、动效、本地设置缓存、会话与路由基础能力在此组合；
 * 所有依赖已登录会话的后端同步器均收口在 AuthenticatedProviders（/_shell 内挂载）。
 */
export function AppProviders({ children, sources, theme, locale, storage, queryClient: providedQueryClient }: { children: ReactNode; sources: AppSources; theme?: ThemeName; locale?: Locale; storage?: Storage; queryClient?: QueryClient }) {
  const [s] = useState(sources);
  const [queryClient] = useState(() => providedQueryClient ?? createAppQueryClient());
  const [clearScoped] = useState(() => () => clearSessionScopedState({ nodeScope: s.nodeScope, queryClient, telemetry: s.telemetry, access: s.access }));
  return (
    <ContractGate guard={s.contract} locale={locale} theme={theme}>
      <QueryClientProvider client={queryClient}>
        <AppSourcesContext.Provider value={s}>
        <SettingsProvider source={s.settings} hints={SETTING_HINTS} storage={storage} sync={false}>
          <MotionProvider>
            <ThemeProvider forced={theme}>
            <PerfProvider>
            <AppearanceEffects />
            <SoundscapeEffects />
            <StageEffects />
            <I18nProvider forced={locale}>
              <SessionContext.Provider value={s.session}>
              <SessionScopeClearContext.Provider value={clearScoped}>
                <EventStreamContext.Provider value={s.events}>
                  <NodeScopeProvider store={s.nodeScope}>
                    <AppClientProvider client={s.client}>
                      <CommandBusProvider>
                      <ShortcutProvider>
                        <TooltipFromSettings>
                          <ToastProvider>{children}<PerfHud /></ToastProvider>
                        </TooltipFromSettings>
                      </ShortcutProvider>
                      </CommandBusProvider>
                    </AppClientProvider>
                  </NodeScopeProvider>
                </EventStreamContext.Provider>
              </SessionScopeClearContext.Provider>
              </SessionContext.Provider>
            </I18nProvider>
            </PerfProvider>
            </ThemeProvider>
          </MotionProvider>
        </SettingsProvider>
        </AppSourcesContext.Provider>
      </QueryClientProvider>
    </ContractGate>
  );
}
