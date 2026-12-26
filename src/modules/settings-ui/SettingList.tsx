import { useState } from "react";
import { clsx } from "clsx";
import { Lock, RotateCcw } from "lucide-react";
import { useFieldsetReason } from "../../domain-ui/access";
import { Badge } from "../../components/base/Badge";
import { HoldToConfirmButton } from "../../components/base/HoldToConfirmButton";
import { useToast } from "../../components/base/toast-context";
import { Tooltip } from "../../components/base/Tooltip";
import { errorDetail } from "../../i18n/backend-text";
import { useI18n } from "../../i18n/i18n-context";
import { unixSeconds } from "../../primitive/time";
import type { SettingScope, SettingValue } from "../../settings/catalog";
import { controlFor } from "../../settings/hints";
import { formatSettingValue, settingValuesEqual, type SettingDescFor } from "../../settings/model";
import { SettingControlView } from "./SettingControls";
import { useResolvedSetting, useSettingHints, useSettingsStore } from "../../settings/settings-context";
import { ThemeSwatchPicker } from "./ThemeSwatchPicker";

export interface SettingListProps<S extends SettingScope> {
  readonly items: readonly SettingDescFor<S>[];
  readonly offline: boolean;
  readonly readOnly?: boolean;
  readonly variant?: "default" | "muted";
}

/** 强类型配置项列表：按作用域 S 隔离项集合，不含任何导航或跨域耦合逻辑。 */
export function SettingList<S extends SettingScope>({
  items,
  offline,
  readOnly,
  variant = "default",
}: SettingListProps<S>) {
  return (
    <div
      className={clsx(
        "flex flex-col divide-y divide-line-subtle overflow-hidden rounded-xl border",
        variant === "muted"
          ? "border-(--card-border) bg-(--table-head-bg)"
          : "hairline-top border-line-subtle bg-surface/90 shadow-highlight",
      )}
    >
      {items.map((desc) => (
        <SettingRow key={desc.key} desc={desc} offline={offline} readOnly={readOnly} />
      ))}
    </div>
  );
}

export interface SettingRowProps<S extends SettingScope> {
  readonly desc: SettingDescFor<S>;
  readonly offline: boolean;
  readonly readOnly?: boolean;
}

/**
 * 单个配置行原语：
 * - account 作用域：立即提交；若手动改回等于默认值则自动 reset 消除脏覆盖；标题旁预留零抖动恢复微交互；
 * - system 作用域：按结构等价计算草稿脏态，必须按住 HoldToConfirmButton 应用；
 * - readOnly：只读展示（用于个人页底部的公开系统策略约束提示）。
 */
export function SettingRow<S extends SettingScope>({ desc, offline, readOnly }: SettingRowProps<S>) {
  const { t, locale, format, text: renderBackend } = useI18n();
  const resolved = useResolvedSetting(desc.key);
  const hints = useSettingHints();
  const store = useSettingsStore();
  const toast = useToast();
  const fieldReason = useFieldsetReason();
  const [draft, setDraft] = useState<SettingValue | undefined>(undefined);

  if (!resolved) return null;

  const hint = hints.get(desc.key);
  const booleanLabels = { on: t("settings.on"), off: t("settings.off") };
  const fmt = (v: SettingValue) => formatSettingValue(v, desc, hint?.format, locale, booleanLabels);
  const limit = store.getState().snapshot?.locks[desc.key];
  const reason = offline
    ? t("settings.offline")
    : fieldReason
      ? fieldReason
      : resolved.locked
        ? t("settings.locked", {
            value: fmt(resolved.value),
            by: limit?.updatedBy ?? "",
            at: limit?.updatedAt ? format.dateTime(unixSeconds(limit.updatedAt)) : "",
          })
        : undefined;
  const disabled = Boolean(reason) || readOnly === true;
  const isAccount = desc.scope === "account";

  const save = async (value: SettingValue) => {
    try {
      if (isAccount && settingValuesEqual(value, desc.default)) {
        await store.reset([desc.key]);
      } else {
        await store.set(desc.key, value);
      }
      setDraft(undefined);
    } catch (e) {
      toast({ title: t("settings.saveFailed"), description: errorDetail(e, renderBackend), tone: "danger" });
    }
  };

  const resetToDefault = async () => {
    try {
      await store.reset([desc.key]);
      setDraft(undefined);
    } catch (e) {
      toast({ title: t("settings.saveFailed"), description: errorDetail(e, renderBackend), tone: "danger" });
    }
  };

  const shown = draft ?? resolved.value;
  const isSystemDirty = !isAccount && draft !== undefined && !settingValuesEqual(draft, resolved.value);
  const isAccountModified =
    isAccount &&
    resolved.origin === "account" &&
    !settingValuesEqual(resolved.value, desc.default);
  const canResetAccount = isAccountModified && !disabled;

  const onChange = (value: SettingValue) => {
    if (isAccount) {
      void save(value);
      return;
    }
    setDraft(settingValuesEqual(value, resolved.value) ? undefined : value);
  };

  const id = `setting-${desc.key.replaceAll(".", "-")}`;
  const text = desc.text[locale];
  const resetTooltip = `${t("settings.reset")} · ${t("settings.default", { value: fmt(desc.default) })}`;

  return (
    <div className="flex flex-col gap-3 px-5 py-4" data-setting={desc.key} data-dirty={isAccountModified || isSystemDirty ? "true" : undefined}>
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <label id={`${id}-label`} className="type-label text-fg">
              {text.title}
            </label>
            {resolved.locked ? (
              <Tooltip content={reason}>
                <span tabIndex={0} aria-label={reason} className="inline-flex text-state-warning">
                  <Lock aria-hidden className="size-3.5" />
                </span>
              </Tooltip>
            ) : null}
            {desc.security ? <Badge tone="warning">{t("settings.security")}</Badge> : null}
            {isAccount ? (
              <span
                data-setting-reset-slot=""
                className={clsx(
                  "inline-flex h-5 items-center gap-1 transition-[opacity,transform] duration-fast ease-out",
                  canResetAccount ? "scale-100 opacity-100" : "pointer-events-none scale-90 opacity-0",
                )}
                aria-hidden={!canResetAccount}
              >
                <span aria-hidden className="size-1.5 rounded-full bg-accent" />
                <Tooltip content={resetTooltip} side="top">
                  <button
                    type="button"
                    tabIndex={canResetAccount ? 0 : -1}
                    aria-label={t("settings.reset")}
                    onClick={() => void resetToDefault()}
                    className="inline-flex size-5 items-center justify-center rounded-full text-fg-tertiary transition-colors duration-fast hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <RotateCcw aria-hidden className="size-3" />
                  </button>
                </Tooltip>
              </span>
            ) : isSystemDirty ? (
              <span aria-hidden className="size-1.5 rounded-full bg-accent" />
            ) : null}
          </div>
          {text.help ? <p className="mt-0.5 text-xs text-fg-tertiary">{text.help}</p> : null}
          <p className="mt-1 font-mono text-2xs text-fg-disabled">
            {desc.key} · {t(`settings.origin.${resolved.origin}`)} · {t("settings.default", { value: fmt(desc.default) })}
          </p>
        </div>
        {desc.key === "ui.theme" ? null : (
          <div className="shrink-0">
            <SettingControlView
              control={controlFor(desc, hint)}
              desc={desc}
              hint={hint}
              value={shown}
              resolved={resolved}
              disabled={disabled}
              reason={reason}
              labelId={`${id}-label`}
              onChange={onChange}
              format={fmt}
            />
          </div>
        )}
      </div>

      {desc.key === "ui.theme" ? (
        <ThemeSwatchPicker
          desc={desc}
          value={String(shown)}
          disabled={disabled}
          reason={reason}
          labelId={`${id}-label`}
          onChange={onChange}
        />
      ) : null}

      {resolved.floor !== undefined && !resolved.raisedFrom ? (
        <p className="text-xs text-fg-tertiary">{t("settings.floor", { value: fmt(resolved.floor) })}</p>
      ) : null}
      {resolved.raisedFrom !== undefined ? (
        <p className="text-xs text-state-warning">
          {t("settings.raised", { from: fmt(resolved.raisedFrom), value: fmt(resolved.value) })}
        </p>
      ) : null}

      <div className="flex items-center gap-2 empty:hidden">
        {isSystemDirty && !readOnly ? (
          <HoldToConfirmButton
            size="sm"
            holdMs={Number(store.resolve("ui.confirm_hold_ms")?.value ?? 1200)}
            onConfirm={() => void save(draft)}
          >
            {t("settings.apply")}
          </HoldToConfirmButton>
        ) : null}
        {desc.key === "ui.confirm_hold_ms" ? (
          <HoldToConfirmButton
            size="sm"
            holdMs={Number(resolved.value)}
            onConfirm={() => toast({ title: t("settings.tried"), tone: "success" })}
          >
            {t("settings.try")}
          </HoldToConfirmButton>
        ) : null}
      </div>
    </div>
  );
}
