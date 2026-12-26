import { useEffect, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { FileWarning, RefreshCw, Unplug } from "lucide-react";
import { BrandLoader, BrandLockup } from "../brand";
import { Button } from "../components/base/Button";
import type { ContractGuard, ContractState } from "../control";
import { SystemRecoveryCompare, SystemRecoveryDetail, SystemRecoveryDialog } from "../components/base/SystemRecoveryDialog";
import { detectLocale, isLocale, translate, type Locale, type MessageKey } from "../i18n/locale";
import { readSettingsCache } from "../settings";
import { applyTheme, themeFromSetting, type ThemeName } from "../theme/theme";

/** 应用还没起来时（核对中、打开时就对不上、连不上）的外观：按上次缓存的 ui.theme / ui.locale，没有缓存按默认与浏览器语言 */
function standaloneLook(): { theme: ThemeName; locale: Locale } {
  const values = readSettingsCache()?.snapshot.values ?? {};
  const locale = values["ui.locale"];
  return {
    theme: themeFromSetting(String(values["ui.theme"] ?? "dark"), globalThis.matchMedia?.("(prefers-color-scheme: dark)").matches ?? true),
    locale: isLocale(locale) ? locale : detectLocale(globalThis.navigator?.languages ?? []),
  };
}

/**
 * 契约门：整个应用的最外层（在设置、权限这些会发 op 的 Provider 外面）。
 * 打开页面先 GET /api/contract 核对指纹，一致才渲染应用；不一致整页说明“网页和控制服务版本不一致”并只给“刷新”，一个 op 都不发。
 * 用着用着被控制服务以契约不一致拒绝时，应用保持原样但不可操作（inert），上面盖一层同样的说明。连不上时说明原因并可重试。
 * 这里在 I18nProvider 外面，文案直接按语言取（打开时按浏览器语言；用着时按页面当前语言）。
 */
export function ContractGate({ guard, locale, theme, children }: { guard: ContractGuard; locale?: Locale; theme?: ThemeName; children: ReactNode }) {
  const state = useSyncExternalStore(guard.subscribe, guard.state);
  const [look] = useState(standaloneLook);
  const appRunning = state.kind === "ok" || (state.kind === "mismatch" && state.when === "request");
  useEffect(() => {
    if (guard.state().kind === "checking") guard.check();
  }, [guard]);
  useLayoutEffect(() => {
    if (!appRunning) applyTheme(theme ?? look.theme);
  }, [appRunning, theme, look]);
  const lang: Locale = locale ?? (appRunning && isLocale(document.documentElement.lang) ? document.documentElement.lang : look.locale);
  const t = (key: MessageKey, vars?: Record<string, string | number>) => translate(lang, key, vars);

  if (state.kind === "checking") return <Connecting label={t("contract.checking")} />;
  if (state.kind === "unreachable") return <Screen tone="offline" t={t} state={state} onRetry={guard.check} />;
  if (state.kind === "mismatch" && state.when === "connect") return <Screen tone="mismatch" t={t} state={state} />;
  const blocked = state.kind === "mismatch";
  return (
    <>
      <div className="contents" inert={blocked || undefined} aria-hidden={blocked || undefined}>
        {children}
      </div>
      {blocked ? <Screen tone="mismatch" overlay t={t} state={state} /> : null}
    </>
  );
}

/** 核对中：前 400 毫秒保持安静避免闪现，之后以电影感 BrandLoader 展示启动连接态 */
function Connecting({ label }: { label: string }) {
  return (
    <div className="grid h-dvh place-items-center bg-page text-fg">
      <BrandLoader context="boot" size="stage" delayMs={400} label={label} />
    </div>
  );
}

const short = (fp: string) => fp.slice(0, 12) + "…" + fp.slice(-4);

function Screen({ tone, overlay = false, t, state, onRetry }: { tone: "mismatch" | "offline"; overlay?: boolean; t: (key: MessageKey, vars?: Record<string, string | number>) => string; state: ContractState; onRetry?: () => void }) {
  const mismatch = state.kind === "mismatch" ? state : null;
  return (
    <SystemRecoveryDialog
      tone={tone === "mismatch" ? "warning" : "danger"}
      presentation={overlay ? "scrim" : "page"}
      brand={<BrandLockup markSize={30} wordmarkSize={12} label="AirCreach" />}
      badge={
        <>
          {tone === "mismatch" ? <FileWarning aria-hidden strokeWidth={1.75} /> : <Unplug aria-hidden strokeWidth={1.75} />}
          {tone === "mismatch" ? t("contract.mismatch.eyebrow") : t("contract.offline.eyebrow")}
        </>
      }
      title={tone === "mismatch" ? t("contract.mismatch.title") : t("contract.offline.title")}
      description={mismatch ? (mismatch.when === "request" ? t("contract.mismatch.request") : t("contract.mismatch.connect")) : t("contract.offline.desc")}
      meta={
        mismatch ? (
          <SystemRecoveryCompare
            left={{ label: t("contract.ours"), value: mismatch.ours, display: short(mismatch.ours), copyLabel: t("contract.copy"), copiedLabel: t("contract.copied") }}
            right={{ label: t("contract.theirs"), value: mismatch.theirs, display: mismatch.theirs ? short(mismatch.theirs) : undefined, copyLabel: t("contract.copy"), copiedLabel: t("contract.copied") }}
          />
        ) : state.kind === "unreachable" ? (
          <SystemRecoveryDetail>{state.error instanceof Error ? state.error.message : String(state.error)}</SystemRecoveryDetail>
        ) : null
      }
      actions={
        mismatch ? (
          <Button variant="primary" size="lg" icon={<RefreshCw aria-hidden className="size-4" />} onClick={() => location.reload()}>
            {t("contract.reload")}
          </Button>
        ) : (
          <Button variant="primary" size="lg" icon={<RefreshCw aria-hidden className="size-4" />} onClick={() => onRetry?.()}>
            {t("contract.retry")}
          </Button>
        )
      }
      details={mismatch ? { summary: t("contract.details"), children: t("contract.mismatch.persist") } : undefined}
    />
  );
}
