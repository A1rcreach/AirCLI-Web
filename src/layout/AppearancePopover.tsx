import { useState } from "react";
import { Popover } from "radix-ui";
import { AnimatePresence } from "motion/react";
import * as Motion from "motion/react-m";
import {
  Check,
  ChevronDown,
  Gauge,
  Languages,
  Monitor,
  Moon,
  Palette,
  Rows3,
  Rows4,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from "lucide-react";
import { clsx } from "clsx";
import { useI18n } from "../i18n/i18n-context";
import { LOCALES, type Locale } from "../i18n/locale";
import { useTheme } from "../theme/theme-context";
import { extractOriginFromEvent } from "../primitive/theme";
import { useSoundscape } from "../primitive/soundscape";
import {
  patchAppearancePrefs,
  useAppearancePrefs,
  type AppearanceDensityChoice,
  type AppearanceMotionChoice,
} from "../theme/appearance-prefs";
import { useSetSetting, useSettingsState, useSettingValue } from "../settings";
import { SPRING_SNAPPY } from "../motion";
import { Tooltip } from "../components/base/Tooltip";

const QUICK_APPEARANCE_THEMES = ["dark", "light", "glass", "system"] as const;
type QuickAppearanceThemeChoice = (typeof QUICK_APPEARANCE_THEMES)[number];

const THEME_META: Readonly<
  Record<
    QuickAppearanceThemeChoice,
    {
      readonly labelKey:
        | "shell.appearance.theme.dark"
        | "shell.appearance.theme.light"
        | "shell.appearance.theme.glass"
        | "shell.appearance.theme.system";
      readonly icon: typeof Moon;
    }
  >
> = {
  dark: { labelKey: "shell.appearance.theme.dark", icon: Moon },
  light: { labelKey: "shell.appearance.theme.light", icon: Sun },
  glass: { labelKey: "shell.appearance.theme.glass", icon: Sparkles },
  system: { labelKey: "shell.appearance.theme.system", icon: Monitor },
};

const LOCALE_LABELS: Readonly<Record<Locale, string>> = {
  "zh-CN": "简体中文",
  en: "English",
};

/**
 * 顶栏「外观」快速偏好弹层：
 * - 一键切换 4 套视觉主题（暗色 / 浅色 / 液态玻璃 / 跟随系统，带迷你可视化色板预览）
 * - 界面密度（舒适 / 紧凑，联动 data-density 并本地持久化）
 * - 动效偏好（完整动效 / 减弱动效，联动 data-motion 并本地持久化）
 * - 界面语言（简体中文 / English）
 */
export function AppearancePopover() {
  const [open, setOpen] = useState(false);
  const soundscape = useSoundscape();
  const { t, locale, setLocale } = useI18n();
  const { themeSetting, setThemeSetting } = useTheme();
  const settingsState = useSettingsState();
  const setSetting = useSetSetting();
  const localPrefs = useAppearancePrefs();

  const rawDensity = String(useSettingValue("ui.density", "comfortable"));
  const effectiveDensity: AppearanceDensityChoice =
    (settingsState.status === "live" ? rawDensity : (localPrefs.density ?? rawDensity)) === "compact"
      ? "compact"
      : "comfortable";

  const rawMotion = String(useSettingValue("ui.motion", "system"));
  const effectiveMotion: AppearanceMotionChoice =
    (settingsState.status === "live" ? rawMotion : (localPrefs.motion ?? rawMotion)) === "reduce"
      ? "reduce"
      : "system";

  const selectDensity = (next: AppearanceDensityChoice) => {
    patchAppearancePrefs({ density: next });
    void setSetting("ui.density", next).catch(() => undefined);
  };

  const selectMotion = (next: AppearanceMotionChoice) => {
    patchAppearancePrefs({ motion: next });
    void setSetting("ui.motion", next).catch(() => undefined);
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Tooltip content={t("shell.appearance")} side="bottom">
        <Popover.Trigger asChild>
          <button
            type="button"
            aria-label={t("shell.appearance")}
            aria-expanded={open}
            aria-haspopup="dialog"
            data-sound="switch"
            className={clsx(
              "inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-[background-color,border-color,color,box-shadow] duration-fast outline-none focus-visible:ring-2 focus-visible:ring-accent",
              open
                ? "border-accent/45 bg-accent-tint text-accent-fg shadow-(--shadow-sm)"
                : "border-line-subtle bg-surface/65 text-fg-secondary hover:border-line hover:bg-hover hover:text-fg",
            )}
          >
            <Palette aria-hidden className="size-3.5 shrink-0" />
            <span className="hidden narrow:inline">{t("shell.appearance")}</span>
            <ChevronDown
              aria-hidden
              className={clsx(
                "hidden size-3 shrink-0 opacity-70 transition-transform duration-fast narrow:inline",
                open && "rotate-180 opacity-100",
              )}
            />
          </button>
        </Popover.Trigger>
      </Tooltip>

      <AnimatePresence>
        {open ? (
          <Popover.Portal forceMount>
            <Popover.Content
              align="end"
              sideOffset={8}
              collisionPadding={12}
              aria-label={t("shell.appearance")}
              className="z-(--z-popover) w-[320px] outline-none"
              asChild
            >
              <Motion.div
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={SPRING_SNAPPY}
                data-surface="overlay"
                data-part="appearance-popover"
                className="overflow-hidden rounded-xl border border-(--overlay-border) bg-(--overlay-bg) p-3.5 shadow-(--overlay-shadow) backdrop-blur-(--surface-blur)"
              >
                {/* 弹层页头 */}
                <div className="mb-3 flex items-center gap-2.5 border-b border-line-subtle pb-2.5">
                  <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-accent/25 bg-accent-tint text-accent-fg">
                    <Palette aria-hidden className="size-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-sm font-semibold leading-tight tracking-tight text-fg">
                      {t("shell.appearance")}
                    </div>
                    <div className="mt-0.5 truncate text-2xs text-fg-tertiary">
                      {t("shell.appearance.subtitle")}
                    </div>
                  </div>
                </div>

                {/* 1. 主题外观（4 张迷你色板可视化选择卡） */}
                <div role="radiogroup" aria-label={t("shell.appearance.theme")} className="space-y-2">
                  <div className="text-2xs font-medium tracking-wide text-fg-tertiary">
                    {t("shell.appearance.theme")}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {QUICK_APPEARANCE_THEMES.map((choice) => {
                      const meta = THEME_META[choice];
                      const Icon = meta.icon;
                      const selected = themeSetting === choice;
                      return (
                        <button
                          key={choice}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          data-sound="switch"
                          onClick={(e) => setThemeSetting(choice, { origin: extractOriginFromEvent(e) })}
                          className={clsx(
                            "group relative flex flex-col gap-1.5 rounded-lg border p-1.5 text-left transition-[border-color,background-color,box-shadow] duration-fast outline-none focus-visible:ring-2 focus-visible:ring-accent",
                            selected
                              ? "border-accent bg-accent-tint/55 ring-1 ring-accent/30"
                              : "border-line-subtle bg-inset/50 hover:border-line hover:bg-hover",
                          )}
                        >
                          {/* 迷你色板预览 */}
                          <div className="ac-theme-swatch w-full p-1.5" data-swatch={choice} aria-hidden>
                            <div className="ac-swatch-card flex h-full flex-col justify-between rounded-[4px] p-1.5">
                              <div className="flex items-center gap-1">
                                <span className="ac-swatch-accent h-1 w-6 rounded-full" />
                                <span className="ac-swatch-line h-1 w-3 rounded-full opacity-60" />
                              </div>
                              <div className="space-y-1">
                                <span className="ac-swatch-line block h-1 w-9 rounded-full" />
                                <span className="ac-swatch-line block h-1 w-6 rounded-full opacity-60" />
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-1 px-0.5">
                            <span className="inline-flex min-w-0 items-center gap-1 text-xs font-medium text-fg">
                              <Icon aria-hidden className="size-3 shrink-0 text-fg-tertiary" />
                              <span className="truncate">{t(meta.labelKey)}</span>
                            </span>
                            {selected ? (
                              <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-accent text-fg-on-accent">
                                <Check aria-hidden className="size-2.5 stroke-[2.75]" />
                              </span>
                            ) : null}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. 界面密度 */}
                <div className="mt-3 space-y-1.5 border-t border-line-subtle pt-3">
                  <div className="text-2xs font-medium tracking-wide text-fg-tertiary">
                    {t("shell.appearance.density")}
                  </div>
                  <div
                    role="radiogroup"
                    aria-label={t("shell.appearance.density")}
                    className="grid grid-cols-2 gap-1 rounded-lg border border-line-subtle bg-inset/70 p-0.5"
                  >
                    {(
                      [
                        { id: "comfortable", labelKey: "shell.appearance.density.comfortable", icon: Rows3 },
                        { id: "compact", labelKey: "shell.appearance.density.compact", icon: Rows4 },
                      ] as const
                    ).map(({ id, labelKey, icon: Icon }) => {
                      const active = effectiveDensity === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-sound="switch"
                          onClick={() => selectDensity(id)}
                          className={clsx(
                            "inline-flex h-7 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-[background-color,color,box-shadow] duration-fast outline-none focus-visible:ring-2 focus-visible:ring-accent",
                            active
                              ? "bg-(--card-bg) text-fg shadow-(--shadow-sm) ring-1 ring-line-subtle"
                              : "text-fg-secondary hover:text-fg",
                          )}
                        >
                          <Icon aria-hidden className="size-3.5 opacity-80" />
                          <span>{t(labelKey)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. 动效偏好 */}
                <div className="mt-2.5 space-y-1.5">
                  <div className="text-2xs font-medium tracking-wide text-fg-tertiary">
                    {t("shell.appearance.motion")}
                  </div>
                  <div
                    role="radiogroup"
                    aria-label={t("shell.appearance.motion")}
                    className="grid grid-cols-2 gap-1 rounded-lg border border-line-subtle bg-inset/70 p-0.5"
                  >
                    {(
                      [
                        { id: "system", labelKey: "shell.appearance.motion.full", icon: Sparkles },
                        { id: "reduce", labelKey: "shell.appearance.motion.reduce", icon: Gauge },
                      ] as const
                    ).map(({ id, labelKey, icon: Icon }) => {
                      const active = effectiveMotion === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-sound="switch"
                          onClick={() => selectMotion(id)}
                          className={clsx(
                            "inline-flex h-7 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-[background-color,color,box-shadow] duration-fast outline-none focus-visible:ring-2 focus-visible:ring-accent",
                            active
                              ? "bg-(--card-bg) text-fg shadow-(--shadow-sm) ring-1 ring-line-subtle"
                              : "text-fg-secondary hover:text-fg",
                          )}
                        >
                          <Icon aria-hidden className="size-3.5 opacity-80" />
                          <span>{t(labelKey)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 4. 交互微音效（默认关闭） */}
                <div className="mt-2.5 space-y-1.5 border-t border-line-subtle pt-2.5">
                  <div className="flex items-center gap-1 text-2xs font-medium tracking-wide text-fg-tertiary">
                    {soundscape.enabled ? (
                      <Volume2 aria-hidden className="size-3" />
                    ) : (
                      <VolumeX aria-hidden className="size-3" />
                    )}
                    <span>{t("shell.appearance.sound")}</span>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label={t("shell.appearance.sound")}
                    className="grid grid-cols-2 gap-1 rounded-lg border border-line-subtle bg-inset/70 p-0.5"
                  >
                    {([false, true] as const).map((nextEnabled) => {
                      const active = soundscape.enabled === nextEnabled;
                      return (
                        <button
                          key={nextEnabled ? "on" : "off"}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-sound="off"
                          onClick={() => {
                            soundscape.setEnabled(nextEnabled);
                            if (nextEnabled) soundscape.preview("switch");
                          }}
                          className={clsx(
                            "inline-flex h-7 items-center justify-center gap-1 rounded-md text-xs font-medium transition-[background-color,color,box-shadow] duration-fast outline-none focus-visible:ring-2 focus-visible:ring-accent",
                            active
                              ? "bg-(--card-bg) text-fg shadow-(--shadow-sm) ring-1 ring-line-subtle"
                              : "text-fg-secondary hover:text-fg",
                          )}
                        >
                          <span>
                            {nextEnabled ? t("shell.appearance.sound.on") : t("shell.appearance.sound.off")}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 5. 界面语言 */}
                <div className="mt-2.5 space-y-1.5 border-t border-line-subtle pt-2.5">
                  <div className="flex items-center gap-1 text-2xs font-medium tracking-wide text-fg-tertiary">
                    <Languages aria-hidden className="size-3" />
                    <span>{t("shell.appearance.language")}</span>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label={t("shell.appearance.language")}
                    className="grid grid-cols-2 gap-1 rounded-lg border border-line-subtle bg-inset/70 p-0.5"
                  >
                    {LOCALES.map((loc) => {
                      const active = locale === loc;
                      return (
                        <button
                          key={loc}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-sound="switch"
                          onClick={() => setLocale(loc)}
                          className={clsx(
                            "inline-flex h-7 items-center justify-center gap-1 rounded-md text-xs font-medium transition-[background-color,color,box-shadow] duration-fast outline-none focus-visible:ring-2 focus-visible:ring-accent",
                            active
                              ? "bg-(--card-bg) text-fg shadow-(--shadow-sm) ring-1 ring-line-subtle"
                              : "text-fg-secondary hover:text-fg",
                          )}
                        >
                          <span>{LOCALE_LABELS[loc]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </Motion.div>
            </Popover.Content>
          </Popover.Portal>
        ) : null}
      </AnimatePresence>
    </Popover.Root>
  );
}
