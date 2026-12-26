import { clsx } from "clsx";
import { ThemePreviewSwatch, type ThemePreviewChoice } from "../../components/base/ThemePreviewSwatch";
import { useI18n } from "../../i18n/i18n-context";
import { tKey } from "../../i18n/locale";
import { includesLiteral } from "../../primitive/includes-literal";
import { extractOriginFromEvent } from "../../primitive/theme";
import { isThemeName, THEMES } from "../../theme/theme";
import { useOptionalTheme, type ThemeSetting } from "../../theme/theme-context";
import type { SettingDesc, SettingValue } from "../../settings/catalog";

const THEME_ORDER: readonly string[] = ["system", ...THEMES];

export interface ThemeSwatchPickerProps {
  readonly desc: SettingDesc;
  readonly value: string;
  readonly disabled: boolean;
  readonly reason?: string;
  readonly labelId: string;
  readonly onChange: (value: SettingValue) => void;
}

function toPreviewChoice(value: string): ThemePreviewChoice {
  if (value === "system" || isThemeName(value)) return value;
  return "dark";
}

/** 主题色板选择器：实时联动 ThemeProvider 径向转场动画，预览卡由 ThemePreviewSwatch 单一真相源驱动。 */
export function ThemeSwatchPicker({
  desc,
  value,
  disabled,
  reason,
  labelId,
  onChange,
}: ThemeSwatchPickerProps) {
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
      className="grid grid-cols-2 gap-2.5 pt-1 narrow:grid-cols-4"
    >
      {values.map((v) => {
        const selected = value === v;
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
                const next: ThemeSetting = v === "system" ? "system" : v;
                themeCtx.setThemeSetting(next, { origin: extractOriginFromEvent(e) });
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
            <ThemePreviewSwatch theme={toPreviewChoice(v)} className="h-12" />
            <div className="flex items-center justify-between gap-1 px-0.5">
              <span className={clsx("truncate text-xs", selected ? "font-medium text-fg" : "text-fg-secondary")}>
                {label(v)}
              </span>
              {selected ? <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-accent" /> : null}
            </div>
          </button>
        );
      })}
    </div>
  );
}
