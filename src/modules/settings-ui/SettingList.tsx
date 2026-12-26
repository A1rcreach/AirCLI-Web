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
import { formatSettingValue, type SettingDescFor } from "../../settings/model";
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
 * - account 作用域：立即提交并在自定义值时提供一键恢复默认；
 * - system 作用域：暂存草稿，必须按住 HoldToConfirmButton 应用；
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

  const save = async (value: SettingValue) => {
    try {
      await store.set(desc.key, value);
      setDraft(undefined);
    } catch (e) {
      toast({ title: t("settings.saveFailed"), description: errorDetail(e, renderBackend), tone: "danger" });
    }
  };

  const shown = draft ?? resolved.value;
  const isAccount = desc.scope === "account";
  const onChange = (value: SettingValue) => (isAccount ? void save(value) : setDraft(value));
  const id = `setting-${desc.key.replaceAll(".", "-")}`;
  const text = desc.text[locale];

  return (
    <div className="flex flex-col gap-3 px-5 py-4" data-setting={desc.key}>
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
        {!isAccount && draft !== undefined && !readOnly ? (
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
        {isAccount && resolved.origin === "account" && !disabled ? (
          <button
            type="button"
            onClick={() => void store.reset([desc.key])}
            className="inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs text-fg-tertiary hover:bg-hover hover:text-fg"
          >
            <RotateCcw aria-hidden className="size-3" />
            {t("settings.reset")}
          </button>
        ) : null}
      </div>
    </div>
  );
}
