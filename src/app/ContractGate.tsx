import { useEffect, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { FileWarning, LoaderCircle, RefreshCw, Unplug } from "lucide-react";
import type { ContractGuard, ContractState } from "../control";
import { buttonClassName } from "../components/base/button-styles";
import { detectLocale, isLocale, translate, type Locale, type MessageKey } from "../i18n/locale";
import { readSettingsCache } from "../settings";
import { applyTheme, themeFromSetting, type ThemeName } from "../theme/theme";

/** 应用还没起来时（核对中、打开时就对不上、连不上）的外观：按上次缓存的 ui.theme / ui.locale，没有缓存按默认与浏览器语言 */
function standaloneLook(): { theme: ThemeName; locale: Locale } {
  const values = readSettingsCache(globalThis.localStorage)?.snapshot.values ?? {};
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

/** 核对中：前 400 毫秒什么都不画（通常这时已经核对完），之后才显示一行“正在连接” */
function Connecting({ label }: { label: string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setShown(true), 400);
    return () => clearTimeout(id);
  }, []);
  return (
    <div role="status" aria-label={label} className="grid h-dvh place-items-center bg-page text-fg">
      {shown ? (
        <span className="inline-flex items-center gap-2 text-sm text-fg-tertiary">
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          {label}
        </span>
      ) : null}
    </div>
  );
}

const short = (fp: string) => fp.slice(0, 12) + "…" + fp.slice(-4);

function Screen({ tone, overlay = false, t, state, onRetry }: { tone: "mismatch" | "offline"; overlay?: boolean; t: (key: MessageKey, vars?: Record<string, string | number>) => string; state: ContractState; onRetry?: () => void }) {
  const mismatch = state.kind === "mismatch" ? state : null;
  const Icon = tone === "mismatch" ? FileWarning : Unplug;
  const title = tone === "mismatch" ? t("contract.mismatch.title") : t("contract.offline.title");
  const detail = state.kind === "unreachable" ? (state.error instanceof Error ? state.error.message : String(state.error)) : null;
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="contract-title"
      aria-describedby="contract-desc"
      className={overlay ? "fixed inset-0 z-(--z-toast) grid place-items-center bg-scrim p-6 backdrop-blur-md" : "glow-hero noise relative grid h-dvh place-items-center overflow-hidden bg-page text-fg p-6"}
    >
      <section className="material-glass relative w-full max-w-lg overflow-hidden rounded-xl p-7 shadow-xl">
        <div aria-hidden className={"pointer-events-none absolute inset-x-0 top-0 h-px " + (tone === "mismatch" ? "bg-state-warning" : "bg-state-danger")} />
        <span className={"mb-5 grid size-11 place-items-center rounded-lg " + (tone === "mismatch" ? "bg-state-warning-soft text-state-warning" : "bg-state-danger-soft text-state-danger")}>
          <Icon aria-hidden className="size-5" />
        </span>
        <p className="type-overline mb-1.5">{tone === "mismatch" ? t("contract.mismatch.eyebrow") : t("contract.offline.eyebrow")}</p>
        <h1 id="contract-title" className="type-headline text-fg">
          {title}
        </h1>
        <div id="contract-desc" className="mt-3 flex flex-col gap-2 text-sm leading-6 text-fg-secondary">
          {mismatch ? (
            <>
              <p>{mismatch.when === "request" ? t("contract.mismatch.request") : t("contract.mismatch.connect")}</p>
              <p>{t("contract.mismatch.refresh")}</p>
            </>
          ) : (
            <p>{t("contract.offline.desc")}</p>
          )}
        </div>
        {mismatch ? (
          <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-md border border-line-subtle bg-inset px-4 py-3 font-mono text-xs">
            <dt className="text-fg-tertiary">{t("contract.ours")}</dt>
            <dd className="truncate text-fg" title={mismatch.ours}>
              {short(mismatch.ours)}
            </dd>
            <dt className="text-fg-tertiary">{t("contract.theirs")}</dt>
            <dd className="truncate text-state-warning" title={mismatch.theirs ?? undefined}>
              {mismatch.theirs ? short(mismatch.theirs) : "—"}
            </dd>
          </dl>
        ) : detail ? (
          <p className="mt-5 break-words rounded-md border border-line-subtle bg-inset px-4 py-3 font-mono text-xs text-fg-secondary">{detail}</p>
        ) : null}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {mismatch ? (
            <button type="button" autoFocus onClick={() => location.reload()} className={buttonClassName("primary", "lg")}>
              <RefreshCw aria-hidden className="size-4" />
              {t("contract.reload")}
            </button>
          ) : (
            <button type="button" autoFocus onClick={onRetry} className={buttonClassName("primary", "lg")}>
              <RefreshCw aria-hidden className="size-4" />
              {t("contract.retry")}
            </button>
          )}
          {mismatch ? <p className="text-xs text-fg-tertiary">{t("contract.mismatch.persist")}</p> : null}
        </div>
      </section>
    </div>
  );
}
