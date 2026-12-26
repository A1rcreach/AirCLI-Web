import { useMemo, useState, type ReactNode } from "react";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { ActionFeedbackContext, AppClientProvider, createAppQueryClient, type ActionFeedback } from "../api";
import { ControlError } from "../control";
import { AppSourcesContext } from "../ports";
import { NodeScopeProvider } from "../node-scope";
import { MotionProvider } from "../runtime/motion";
import { useAppearancePrefs } from "../runtime/appearance-prefs";
import { SoundscapeEffects } from "../runtime/soundscape";
import { StageEffects } from "../theme/StageEffects";
import { PerfProvider, type PerfThemeInput } from "../runtime/perf";
import { PerfHud } from "../layout/PerfHud";
import { ThemeProvider } from "../theme/ThemeProvider";
import { useOptionalTheme } from "../theme/theme-context";
import { AppearanceEffects } from "../theme/AppearanceEffects";
import { I18nProvider } from "../i18n/I18nProvider";
import { useI18n } from "../i18n/i18n-context";
import { clearSessionScopedState, SessionContext, SessionScopeClearContext } from "../session";
import { EventStreamContext } from "../events";
import { TooltipProvider } from "../components/base/Tooltip";
import { ToastProvider } from "../components/base/ToastProvider";
import { useToast } from "../components/base/toast-context";
import { UILocaleProvider } from "../components/base/ui-locale";
import type { UILocaleLabels } from "../components/base/ui-locale-context";
import { ShortcutProvider } from "../runtime/keyboard";
import { CommandBusProvider } from "../runtime/command-bus";
import { SettingsProvider, useSettingsState, useSettingValue } from "../settings";
import { SETTING_HINTS } from "../modules/registry";
import type { ThemeName } from "../theme/theme";
import type { Locale } from "../i18n/locale";
import type { AppSources } from "./sources";
import { ContractGate } from "./ContractGate";

function MotionFromSettings({ children }: { children: ReactNode }) {
  const settingsState = useSettingsState();
  const rawPref = String(useSettingValue("ui.motion", "system"));
  const localPrefs = useAppearancePrefs();
  const pref = settingsState.status === "live" ? rawPref : (localPrefs.motion ?? rawPref);
  return <MotionProvider preference={pref === "reduce" ? "reduce" : "system"}>{children}</MotionProvider>;
}

function TooltipFromSettings({ children }: { children: ReactNode }) {
  return <TooltipProvider delayDuration={useSettingValue("ui.tooltip_delay_ms", 300)}>{children}</TooltipProvider>;
}

function ToastFromSettings({ children }: { children: ReactNode }) {
  return <ToastProvider defaultDurationMs={useSettingValue("ui.toast_duration_ms", 5000)}>{children}</ToastProvider>;
}

function UILocaleFromI18n({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const labels = useMemo<UILocaleLabels>(
    () => ({
      toastClose: t("toast.close"),
      selectPlaceholder: t("select.placeholder"),
      dialogClose: t("dialog.close"),
      dialogUnsavedTitle: t("dialog.unsavedTitle"),
      dialogUnsavedDescription: t("dialog.unsavedDescription"),
      dialogKeepEditing: t("dialog.keepEditing"),
      dialogDiscard: t("dialog.discard"),
      confirmHolding: t("confirm.holding"),
      confirmDone: t("confirm.done"),
      confirmHoldHint: (seconds) => t("confirm.holdHint", { seconds }),
      confirmCancel: t("confirm.cancel"),
      confirmOk: t("confirm.ok"),
      confirmTypePrompt: t("confirm.typePrompt"),
      confirmTypeMismatch: t("confirm.typeMismatch"),
      fieldOptional: t("field.optional"),
      fieldListRemove: (item) => t("field.list.remove", { item }),
      searchClear: t("common.search.clear"),
      refresh: t("common.refresh"),
    }),
    [t],
  );
  return <UILocaleProvider labels={labels}>{children}</UILocaleProvider>;
}

function PerfProviderWithTheme({ children }: { children: ReactNode }) {
  const themeCtx = useOptionalTheme();
  const themeInput: PerfThemeInput | undefined = themeCtx
    ? {
        theme: themeCtx.theme,
        surfaceMode: themeCtx.manifest.surfaceMode,
        materialTier: themeCtx.materialTier,
        renderCapability: themeCtx.renderCapability,
        setMaterialTierCeiling: themeCtx.setMaterialTierCeiling,
      }
    : undefined;
  return <PerfProvider themeInput={themeInput}>{children}</PerfProvider>;
}

function ActionFeedbackBridge({ children }: { children: ReactNode }) {
  const toast = useToast();
  const { t, text } = useI18n();
  const feedback = useMemo<ActionFeedback>(
    () => ({
      onSuccess: (message) => {
        toast(typeof message === "string" ? { title: message, tone: "success" } : { ...message, tone: "success" });
      },
      onError: (error) => {
        const rendered = error.cause instanceof ControlError && error.cause.text ? text(error.cause.text) : error.message;
        const detail = [rendered, error.code, error.requestId && t("error.requestId", { id: error.requestId })]
          .filter(Boolean)
          .join(" · ");
        toast({ title: t("action.failed"), description: detail, tone: "danger" });
      },
    }),
    [toast, t, text],
  );
  return <ActionFeedbackContext.Provider value={feedback}>{children}</ActionFeedbackContext.Provider>;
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
          <MotionFromSettings>
            <ThemeProvider forced={theme}>
            <PerfProviderWithTheme>
            <AppearanceEffects />
            <SoundscapeEffects />
            <StageEffects />
            <I18nProvider forced={locale}>
              <UILocaleFromI18n>
                <SessionContext.Provider value={s.session}>
                <SessionScopeClearContext.Provider value={clearScoped}>
                  <EventStreamContext.Provider value={s.events}>
                    <NodeScopeProvider store={s.nodeScope}>
                      <AppClientProvider client={s.client}>
                        <CommandBusProvider>
                        <ShortcutProvider>
                          <TooltipFromSettings>
                            <ToastFromSettings><ActionFeedbackBridge>{children}</ActionFeedbackBridge><PerfHud /></ToastFromSettings>
                          </TooltipFromSettings>
                        </ShortcutProvider>
                        </CommandBusProvider>
                      </AppClientProvider>
                    </NodeScopeProvider>
                  </EventStreamContext.Provider>
                </SessionScopeClearContext.Provider>
                </SessionContext.Provider>
              </UILocaleFromI18n>
            </I18nProvider>
            </PerfProviderWithTheme>
            </ThemeProvider>
          </MotionFromSettings>
        </SettingsProvider>
        </AppSourcesContext.Provider>
      </QueryClientProvider>
    </ContractGate>
  );
}
