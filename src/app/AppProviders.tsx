import { useState, type ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { AppClientProvider, createAppQueryClient } from "../api";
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
import { AuditSourceContext } from "../modules/audit/audit-source-context";
import { CertSourceContext } from "../modules/certificates/cert-source-context";
import { IdentitySourceContext } from "../modules/identity/identity-source-context";
import { MonitorSourceContext } from "../modules/monitoring/monitor-source-context";
import { SystemSourceContext } from "../modules/system/system-source-context";
import { OverviewSourceContext } from "../modules/overview/overview-source-context";
import { GatewaySourceContext } from "../modules/sites/gateway-source-context";
import { ServicesSourceContext } from "../modules/services/services-source-context";
import { RuntimesSourceContext } from "../modules/runtimes/runtimes-source-context";
import { NodesSourceContext } from "../modules/nodes/nodes-source-context";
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

/** 业务模块的数据源（只读注入，没有状态） */
function ModuleSources({ s, children }: { s: AppSources; children: ReactNode }) {
  return (
    <AuditSourceContext.Provider value={s.audit}>
      <CertSourceContext.Provider value={s.certs}>
        <IdentitySourceContext.Provider value={s.identity}>
          <MonitorSourceContext.Provider value={s.monitor}>
            <SystemSourceContext.Provider value={s.system}>
              <OverviewSourceContext.Provider value={s.overview}>
                <GatewaySourceContext.Provider value={s.gateway}>
                  <ServicesSourceContext.Provider value={s.services}>
                    <RuntimesSourceContext.Provider value={s.runtimes}>
                    <NodesSourceContext.Provider value={s.nodes}>{children}</NodesSourceContext.Provider>
                  </RuntimesSourceContext.Provider>
                  </ServicesSourceContext.Provider>
                </GatewaySourceContext.Provider>
              </OverviewSourceContext.Provider>
            </SystemSourceContext.Provider>
          </MonitorSourceContext.Provider>
        </IdentitySourceContext.Provider>
      </CertSourceContext.Provider>
    </AuditSourceContext.Provider>
  );
}

/** 全局 Provider 的唯一组合点；测试用同一个组合，只是数据源换成替身。 */
export function AppProviders({ children, sources, theme, locale, storage }: { children: ReactNode; sources: AppSources; theme?: ThemeName; locale?: Locale; storage?: Storage }) {
  const [s] = useState(sources);
  const [queryClient] = useState(() => createAppQueryClient());
  return (
    <ContractGate guard={s.contract} locale={locale} theme={theme}>
      <QueryClientProvider client={queryClient}>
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
                            <ModuleSources s={s}>
                              <ShortcutProvider>
                                <TooltipFromSettings>
                                  <ToastProvider>{children}</ToastProvider>
                                </TooltipFromSettings>
                              </ShortcutProvider>
                            </ModuleSources>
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
      </QueryClientProvider>
    </ContractGate>
  );
}
