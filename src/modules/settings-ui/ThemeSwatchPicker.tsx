import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";
import { tKey } from "../../i18n/locale";
import { includesLiteral } from "../../primitive/includes-literal";
import { extractOriginFromEvent } from "../../primitive/theme";
import { getThemeManifest, isThemeName, THEMES } from "../../theme/theme";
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

/** 主题色板选择器：实时联动 ThemeProvider 径向转场动画，预览卡完全由设计令牌与主题清单驱动。 */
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
                    style={{ background: "var(--theme-preview-frost-blob-a)" }}
                  />
                  <span
                    className="absolute -bottom-1 right-1 size-7 rounded-full blur-[6px]"
                    style={{ background: "var(--theme-preview-frost-blob-b)" }}
                  />
                  <span className="ac-theme-preview-frost-pane absolute inset-x-1.5 bottom-1.5 top-2 rounded-sm border" />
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
