import { useState, type ReactNode } from "react";
import { clsx } from "clsx";
import { Lock, RotateCcw } from "lucide-react";
import { errorDetail } from "../i18n/backend-text";
import { useI18n } from "../i18n/i18n-context";
import { getThemeManifest, isThemeName, THEMES } from "../theme/theme";
import { useOptionalTheme, type ThemeSetting } from "../theme/theme-context";
import { extractOriginFromEvent } from "../primitive/theme";

import { ListSkeleton } from "../primitive/loading";
import { AppLink } from "../routing";
import { ScrollRegion } from "../layout/ScrollRegion";
import { Tooltip } from "../components/base/Tooltip";
import { Badge } from "../components/base/Badge";
import { HoldToConfirmButton } from "../components/base/HoldToConfirmButton";
import { useToast } from "../components/base/toast-context";
import type { SettingDesc, SettingScope, SettingValue } from "./catalog";
import { AccessFieldset } from "../access/ui";
import { useFieldsetReason } from "../access/ui";
import { controlFor, type SettingFormat, type SettingHint } from "./hints";
import { PatternListControl } from "./PatternListControl";
import { SequenceListControl } from "./SequenceListControl";
import { OrderedListControl } from "./OrderedListControl";
import { SoundscapePreference } from "./SoundscapePreference";
import type { Resolved } from "./resolve";
import { useResolvedSetting, useSettingHints, useSettingsState, useSettingsStore } from "./settings-context";
import { unixSeconds } from "../primitive/time";
import { includesLiteral } from "../primitive/includes-literal";
import { tKey } from "../i18n/locale";

/**
 * 配置面板：只读“目录 + 提示”，按作用范围与类别聚合渲染，不认识任何业务模块。
 * account 项立即保存（自助操作，不弹确认）；system 项按住应用。
 * 不是配置项、但属于“个人”这一组的页面（如我的登录会话）由装配方经 pages 交进来，面板只负责导航和页框。
 */
export interface SettingsExtraPage {
  /** 地址里的类别段：/settings/<id> */
  id: string;
  title: string;
  content: ReactNode;
}

export function SettingsPanel({ category, scope, pages = [] }: { category: string; scope: SettingScope; pages?: readonly SettingsExtraPage[] }) {
  const { t, locale } = useI18n();
  const state = useSettingsState();
  const catalog = state.catalog;
  if (!catalog) return <div className="p-4"><ListSkeleton rows={6} label={t("settings.loading")} /></div>;
  const groups: [SettingScope, string[]][] = (["account", "system"] as const).map((s) => [s, [...new Set(catalog.items.filter((d) => d.scope === s).sort((a, b) => a.order - b.order).map((d) => d.category))]]);
  const items = catalog.items.filter((d) => d.scope === scope && d.category === category).sort((a, b) => a.order - b.order);
  const publicItems = scope === "account" ? catalog.items.filter((d) => d.scope === "system" && d.public && d.category === category) : [];
  const page = scope === "account" ? pages.find((p) => p.id === category) : undefined;
  const title = page ? page.title : (catalog.categories[category]?.[locale] ?? category);
  const offline = state.status === "offline";

  return (
    <div className="flex min-h-0 flex-1 flex-col compact:flex-row">
      {/* 窄屏：类别导航收成顶部一条可横滑的分段栏；宽屏：左侧分组列表 */}
      <nav aria-label={t("module.settings")} className="flex shrink-0 flex-col border-b border-line-subtle bg-surface/35 compact:w-56 compact:border-b-0 compact:border-r">
        <ScrollRegion axis="both" className="flex gap-5 px-4 py-2.5 compact:block compact:p-3" restorationId="settings.categories">
          {groups.map(([s, cats]) => (
            <div key={s} className="flex shrink-0 items-center gap-2 compact:mb-5 compact:block">
              <p className="type-overline shrink-0 compact:mb-1.5 compact:px-2">{t(s === "account" ? "settings.group.personal" : "settings.group.system")}</p>
              <ul className="flex gap-1 compact:flex-col compact:gap-0.5">
                {cats.map((c) => (
                  <CategoryLink key={c} id={c} scope={s} active={c === category && s === scope} label={catalog.categories[c]?.[locale] ?? c} />
                ))}
                {s === "account" ? pages.map((p) => <CategoryLink key={p.id} id={p.id} scope="account" active={p.id === category && scope === "account"} label={p.title} />) : null}
              </ul>
            </div>
          ))}
        </ScrollRegion>
      </nav>
      <ScrollRegion label={title} id="main-scroll" restorationId="settings.items">
        <div className="mx-auto w-full max-w-3xl px-5 pb-16 pt-6 animate-view-in narrow:px-8 narrow:pt-8">
          <p className="type-overline mb-2">{t(scope === "account" ? "settings.group.personal" : "settings.group.system")}</p>
          <h1 className="type-headline mb-6 text-fg">{title}</h1>
          {page ? page.content : null}
          {!page && items.length === 0 && publicItems.length === 0 ? <p className="text-sm text-fg-tertiary">{t("settings.unknownCategory", { category })}</p> : null}
          {page ? null : scope === "system" ? (
            <AccessFieldset op="setting.system.set" legend={title}>
              <SettingList items={items} offline={offline} />
            </AccessFieldset>
          ) : (
            <SettingList items={items} offline={offline} />
          )}
          {scope === "account" && category === "interaction" && !page ? <SoundscapePreference /> : null}
          {publicItems.length > 0 ? (
            <section className="mt-8">
              <p className="type-label mb-2 text-fg-secondary">{t("settings.publicNote")}</p>
              <div className="flex flex-col divide-y divide-line-subtle overflow-hidden rounded-(--card-radius) border border-(--card-border) bg-(--table-head-bg)">
                {publicItems.map((d) => (
                  <SettingRow key={d.key} desc={d} offline={offline} readOnly />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </ScrollRegion>
    </div>
  );
}

function CategoryLink({ id, scope, active, label }: { id: string; scope: SettingScope; active: boolean; label: string }) {
  return (
    <li>
      <AppLink
        to="/governance/settings/$category"
        params={{ category: id }}
        search={scope === "system" ? { scope: "system" } : undefined}
        exact
        aria-current={active ? "page" : undefined}
        className={clsx(
          "relative flex h-9 items-center whitespace-nowrap rounded-md px-3 text-sm transition-[background-color,color,box-shadow] duration-fast narrow:h-8 compact:px-2",
          active ? "bg-(--sidebar-item-bg-active) text-fg shadow-(--sidebar-item-shadow-active) compact:before:absolute compact:before:inset-y-2 compact:before:-left-3 compact:before:w-0.5 compact:before:rounded-full compact:before:bg-accent" : "text-fg-secondary hover:bg-(--sidebar-item-bg-hover) hover:text-fg",
        )}
      >
        <span aria-hidden className={clsx("absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full bg-accent transition-opacity", active ? "opacity-100" : "opacity-0")} />
        {label}
      </AppLink>
    </li>
  );
}

function SettingList({ items, offline }: { items: readonly SettingDesc[]; offline: boolean }) {
  return (
    <div className="hairline-top flex flex-col divide-y divide-line-subtle overflow-hidden rounded-xl border border-line-subtle bg-surface/90 shadow-highlight">
      {items.map((d) => (
        <SettingRow key={d.key} desc={d} offline={offline} />
      ))}
    </div>
  );
}

function formatValue(value: SettingValue, desc: SettingDesc, format: SettingFormat | undefined, locale: "zh-CN" | "en", t: (k: "settings.on" | "settings.off") => string): string {
  if (typeof value === "boolean") return t(value ? "settings.on" : "settings.off");
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "number") {
    if (format === "milliseconds-as-seconds" || desc.key.endsWith("_ms")) return `${(value / 1000).toFixed(1)} s`;
    if (format === "percent" || desc.key === "ui.font_scale") return `${value}%`;
    if (format === "pixels") return `${value} px`;
    if (format === "seconds") return `${value} s`;
    if (format === "minutes") return `${value} min`;
    return String(value);
  }
  return desc.text[locale].values?.[value as string] ?? String(value);
}

function SettingRow({ desc, offline, readOnly }: { desc: SettingDesc; offline: boolean; readOnly?: boolean }) {
  const { t, locale, format, text: renderBackend } = useI18n();
  const resolved = useResolvedSetting(desc.key);
  const hints = useSettingHints();
  const store = useSettingsStore();
  const toast = useToast();
  // system 组由 AccessFieldset 按 setting.system.set 判定；组内各行沿用同一原因
  const fieldReason = useFieldsetReason();
  const [draft, setDraft] = useState<SettingValue | undefined>(undefined);
  if (!resolved) return null;
  const hint = hints.get(desc.key);
  const fmt = (v: SettingValue) => formatValue(v, desc, hint?.format, locale, t);
  const limit = store.getState().snapshot?.locks[desc.key];
  const reason = offline ? t("settings.offline") : fieldReason ? fieldReason : resolved.locked ? t("settings.locked", { value: fmt(resolved.value), by: limit?.updatedBy ?? "", at: limit?.updatedAt ? format.dateTime(unixSeconds(limit.updatedAt)) : "" }) : undefined;
  const disabled = Boolean(reason) || readOnly === true;
  const save = async (value: SettingValue) => {
    try {
      await store.set(desc.key, value);
      setDraft(undefined);
    } catch (e) {
      toast({ title: t("settings.saveFailed"), description: errorDetail(e, renderBackend), tone: "danger" });
    }
  };
  const shown = draft ?? resolved.value;
  const onChange = (value: SettingValue) => (desc.scope === "account" ? void save(value) : setDraft(value));
  const id = `setting-${desc.key.replaceAll(".", "-")}`;
  const text = desc.text[locale];

  return (
    <div className="flex flex-col gap-3 px-5 py-4" data-setting={desc.key}>
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <label id={`${id}-label`} className="type-label text-fg">{text.title}</label>
            {resolved.locked ? (
              <Tooltip content={reason}>
                <span tabIndex={0} aria-label={reason} className="inline-flex text-state-warning">
                  <Lock aria-hidden className="size-3.5" />
                </span>
              </Tooltip>
            ) : null}
            {desc.security ? <Badge tone="warning">{t("settings.security")}</Badge> : null}
          </div>
          {text.help ? <p className="mt-0.5 text-xs text-fg-tertiary">{text.help}</p> : null}
          <p className="mt-1 font-mono text-2xs text-fg-disabled">
            {desc.key} · {t(`settings.origin.${resolved.origin}`)} · {t("settings.default", { value: fmt(desc.default) })}
          </p>
        </div>
        {desc.key === "ui.theme" ? null : (
          <div className="shrink-0">
            <Control desc={desc} hint={hint} control={controlFor(desc, hint)} value={shown} resolved={resolved} disabled={disabled} reason={reason} labelId={`${id}-label`} onChange={onChange} format={fmt} />
          </div>
        )}
      </div>
      {desc.key === "ui.theme" ? (
        <ThemeSwatchPicker desc={desc} value={String(shown)} disabled={disabled} reason={reason} labelId={`${id}-label`} onChange={onChange} />
      ) : null}
      {resolved.floor !== undefined && !resolved.raisedFrom ? <p className="text-xs text-fg-tertiary">{t("settings.floor", { value: fmt(resolved.floor) })}</p> : null}
      {resolved.raisedFrom !== undefined ? <p className="text-xs text-state-warning">{t("settings.raised", { from: fmt(resolved.raisedFrom), value: fmt(resolved.value) })}</p> : null}
      <div className="flex items-center gap-2 empty:hidden">
        {desc.scope === "system" && draft !== undefined && !readOnly ? (
          <HoldToConfirmButton size="sm" holdMs={Number(store.resolve("ui.confirm_hold_ms")?.value ?? 1200)} onConfirm={() => void save(draft)}>
            {t("settings.apply")}
          </HoldToConfirmButton>
        ) : null}
        {desc.key === "ui.confirm_hold_ms" ? (
          <HoldToConfirmButton size="sm" holdMs={Number(resolved.value)} onConfirm={() => toast({ title: t("settings.tried"), tone: "success" })}>
            {t("settings.try")}
          </HoldToConfirmButton>
        ) : null}
        {desc.scope === "account" && resolved.origin === "account" && !disabled ? (
          <button type="button" onClick={() => void store.reset([desc.key])} className="inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs text-fg-tertiary hover:bg-hover hover:text-fg">
            <RotateCcw aria-hidden className="size-3" />
            {t("settings.reset")}
          </button>
        ) : null}
      </div>
    </div>
  );
}

const THEME_ORDER: readonly string[] = ["system", ...THEMES];

function ThemeSwatchPicker({
  desc,
  value,
  disabled,
  reason,
  labelId,
  onChange,
}: {
  desc: SettingDesc;
  value: string;
  disabled: boolean;
  reason?: string;
  labelId: string;
  onChange: (value: SettingValue) => void;
}) {
  const { t, locale } = useI18n();
  const themeCtx = useOptionalTheme();
  const rawValues = desc.values ?? [];
  const values = [
    ...THEME_ORDER.filter((v) => rawValues.includes(v)),
    ...rawValues.filter((v) => !THEME_ORDER.includes(v)),
  ];
  const label = (v: string) => {
    const fromCatalog = desc.text[locale].values?.[v];
    if (fromCatalog) return fromCatalog;
    if (includesLiteral(THEMES, v)) return tKey(t, "shell.theme.", v);
    return v;
  };
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelId}
      aria-disabled={disabled || undefined}
      aria-description={reason}
      className="grid grid-cols-2 gap-2.5 pt-1 narrow:grid-cols-3 wide:grid-cols-6"
    >
      {values.map((v) => {
        const selected = value === v;
        const previewTheme = v === "system" ? undefined : v;
        const previewManifest = isThemeName(v) ? getThemeManifest(v) : undefined;
        const isFrosted = previewManifest?.surfaceMode === "frosted" || previewManifest?.surfaceMode === "refractive";
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-disabled={disabled || undefined}
            data-state={selected ? "active" : "idle"}
            onClick={(e) => {
              if (disabled) return;
              if (themeCtx && (v === "system" || isThemeName(v))) {
                themeCtx.setThemeSetting(v as ThemeSetting, { origin: extractOriginFromEvent(e) });
                return;
              }
              onChange(v);
            }}
            className={clsx(
              "group flex flex-col gap-2 rounded-lg border p-2 text-left transition-[border-color,box-shadow,transform] duration-fast",
              selected
                ? "border-accent bg-accent-soft/25 shadow-[0_0_16px_-4px_var(--color-accent-glow)]"
                : "border-line-subtle bg-inset/60 hover:border-line hover:-translate-y-0.5",
              disabled && "cursor-not-allowed opacity-50",
            )}
          >
            <div
              data-theme={previewTheme}
              data-color-scheme={previewManifest?.colorScheme}
              aria-hidden
              className="relative h-12 w-full overflow-hidden rounded-md border border-line-subtle"
              style={{
                backgroundColor: "var(--color-bg-page)",
                backgroundImage: "var(--brand-aurora-field)",
              }}
            >
              {isFrosted ? (
                <>
                  <span
                    className="absolute -left-1 -top-1 size-7 rounded-full blur-[6px]"
                    style={{ background: "rgb(56 189 248 / 0.90)" }}
                  />
                  <span
                    className="absolute -bottom-1 right-1 size-7 rounded-full blur-[6px]"
                    style={{ background: "rgb(45 212 191 / 0.80)" }}
                  />
                  <span
                    className="absolute inset-x-1.5 bottom-1.5 top-2 rounded-sm border"
                    style={{
                      background: "rgb(255 255 255 / 0.48)",
                      backdropFilter: "blur(8px) saturate(200%)",
                      WebkitBackdropFilter: "blur(8px) saturate(200%)",
                      borderColor: "rgb(255 255 255 / 0.82)",
                      boxShadow: "inset 0 1px 0 0 rgb(255 255 255 / 0.92), 0 4px 10px -4px rgb(12 74 110 / 0.25)",
                    }}
                  />
                </>
              ) : null}
              <span
                className="absolute inset-x-2 top-2 h-1.5 rounded-full"
                style={{ background: "linear-gradient(90deg, var(--brand-ribbon-start), var(--brand-ribbon-mid), var(--brand-ribbon-end))" }}
              />
              <span
                className="absolute bottom-2 left-2 h-2.5 w-8 rounded-xs border"
                style={{ backgroundColor: "var(--color-bg-surface)", borderColor: "var(--brand-edge-glow)" }}
              />
              <svg className="absolute bottom-2 right-2 size-3" viewBox="0 0 16 16" fill="none">
                <path d="M8 1 L9.7 6.3 L15 8 L9.7 9.7 L8 15 L6.3 9.7 L1 8 L6.3 6.3 Z" fill="var(--brand-highlight)" />
              </svg>
            </div>
            <div className="flex items-center justify-between gap-1 px-0.5">
              <span className={clsx("truncate text-xs", selected ? "font-medium text-fg" : "text-fg-secondary")}>{label(v)}</span>
              {selected ? <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-accent" /> : null}
            </div>
          </button>
        );
      })}
    </div>
  );
}

interface ControlProps {
  desc: SettingDesc;
  control: ReturnType<typeof controlFor>;
  hint: SettingHint | undefined;
  value: SettingValue;
  resolved: Resolved;
  disabled: boolean;
  reason?: string;
  labelId: string;
  onChange: (value: SettingValue) => void;
  format: (value: SettingValue) => string;
}

function Control({ desc, hint, control, value, resolved, disabled, reason, labelId, onChange, format }: ControlProps) {
  const { t, locale } = useI18n();
  const common = { "aria-labelledby": labelId, "aria-disabled": disabled || undefined, "aria-description": reason };
  const label = (v: string) => desc.text[locale].values?.[v] ?? v;
  let body: ReactNode;
  if (control === "switch") {
    const on = value === true;
    body = (
      <button type="button" role="switch" aria-checked={on} {...common} onClick={() => !disabled && onChange(!on)}
        className={clsx("relative inline-flex h-5 w-9 items-center rounded-full border transition-colors duration-normal", on ? "border-transparent bg-accent shadow-[0_0_12px_-2px_var(--color-accent-glow)]" : "border-line bg-pressed", disabled && "opacity-50")}>
        <span className={clsx("block size-4 rounded-full shadow-raised transition-transform duration-normal ease-spring", on ? "translate-x-[17px] bg-fg-on-accent" : "translate-x-0.5 bg-fg")} />
        <span className="sr-only">{t(on ? "settings.on" : "settings.off")}</span>
      </button>
    );
  } else if (control === "segmented" || control === "select") {
    const values = desc.values ?? [];
    body = control === "segmented" ? (
      <div role="radiogroup" {...common} className="inline-flex rounded-md border border-line-subtle bg-page p-0.5">
        {values.map((v) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} aria-disabled={disabled || undefined} onClick={() => !disabled && onChange(v)}
            className={clsx("h-7 rounded-sm px-2.5 text-xs transition-colors duration-fast", value === v ? "bg-raised text-fg shadow-raised" : "text-fg-tertiary hover:text-fg")}>
            {label(v)}
          </button>
        ))}
      </div>
    ) : (
      <select {...common} disabled={disabled} value={String(value)} onChange={(e) => onChange(e.target.value)} className="h-8 rounded-md border border-line bg-surface px-2 text-sm text-fg">
        {values.map((v) => (
          <option key={v} value={v}>{label(v)}</option>
        ))}
      </select>
    );
  } else if (control === "slider") {
    const min = Math.max(desc.min ?? 0, resolved.floor ?? -Infinity);
    body = (
      <div className="flex items-center gap-3">
        <input type="range" {...common} min={min} max={desc.max} step={desc.step ?? 1} value={Number(value)} disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))} className="w-44 accent-(--color-accent)" />
        <output className="w-16 text-right font-mono text-xs text-fg-secondary">{format(value)}</output>
      </div>
    );
  } else if (control === "key-sequences") {
    body = <SequenceListControl value={Array.isArray(value) ? (value as string[]) : []} targets={hint?.sequences?.targets ?? []} disabled={disabled} labelId={labelId} onChange={(next) => onChange([...next])} />;
  } else if (control === "patterns") {
    body = <PatternListControl value={Array.isArray(value) ? (value as string[]) : []} pattern={desc.pattern} maxItems={desc.maxItems} disabled={disabled} labelId={labelId} onChange={(next) => onChange([...next])} />;
  } else if (control === "ordered-checklist") {
    body = <OrderedListControl value={Array.isArray(value) ? (value as string[]) : []} options={desc.values ?? []} label={label} disabled={disabled} labelId={labelId} onChange={onChange} />;
  } else if (control === "checklist") {
    const selected = new Set(Array.isArray(value) ? value : []);
    body = (
      <div role="group" {...common} className="flex max-w-sm flex-wrap justify-end gap-1.5">
        {(desc.values ?? []).map((v) => (
          <button key={v} type="button" aria-pressed={selected.has(v)} aria-disabled={disabled || undefined}
            onClick={() => { if (disabled) return; const next = new Set(selected); if (next.has(v)) next.delete(v); else next.add(v); onChange((desc.values ?? []).filter((x) => next.has(x))); }}
            className={clsx("h-7 rounded-full border px-2.5 font-mono text-2xs transition-colors", selected.has(v) ? "border-accent bg-accent-tint text-fg" : "border-line-subtle text-fg-tertiary hover:text-fg")}>
            {label(v)}
          </button>
        ))}
      </div>
    );
  } else {
    const rules = Array.isArray(value) ? value : [];
    body = rules.length === 0 ? <p className="max-w-xs text-right text-xs text-fg-tertiary">{t("settings.rules.empty")}</p> : (
      <ul className="flex flex-col gap-1 font-mono text-xs text-fg-secondary">{rules.map((r) => <li key={r}>{r}</li>)}</ul>
    );
  }
  return reason && disabled ? <Tooltip content={reason}><span className="inline-flex">{body}</span></Tooltip> : <>{body}</>;
}
