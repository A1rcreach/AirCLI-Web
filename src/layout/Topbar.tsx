import { DropdownMenu } from "radix-ui";
import { Search, PanelRight, Menu, Moon, Sun, Sparkles, Languages, Check } from "lucide-react";
import type { ReactNode } from "react";
import { useI18n } from "../i18n/i18n-context";
import { useTheme } from "../theme/theme-context";
import { THEMES, type ThemeName } from "../theme/theme";
import { LOCALES } from "../i18n/locale";
import { findModuleByPath } from "../modules/registry";
import { Kbd } from "../components/base/Kbd";
import { Tooltip } from "../components/base/Tooltip";
import { useShell } from "./shell-context";
import { useCurrentRoute } from "../routing";

const themeIcons: Record<ThemeName, ReactNode> = {
  dark: <Moon aria-hidden className="size-4" />,
  light: <Sun aria-hidden className="size-4" />,
  glass: <Sparkles aria-hidden className="size-4" />,
};

function IconButton({ label, onClick, pressed, children }: { label: string; onClick?: () => void; pressed?: boolean; children: ReactNode }) {
  return (
    <Tooltip content={label} side="bottom">
      <button
        type="button"
        aria-label={label}
        aria-pressed={pressed}
        onClick={onClick}
        className="inline-flex size-8 items-center justify-center rounded-sm text-fg-tertiary transition-colors duration-fast hover:bg-hover hover:text-fg aria-pressed:bg-pressed aria-pressed:text-fg"
      >
        {children}
      </button>
    </Tooltip>
  );
}

/** 顶栏：面包屑、命令面板入口、详情面板开关、主题与语言。高度固定，带玻璃材质。 */
/** notifications：通知入口（由应用装配点传入，外框不认识业务模块） */
export function Topbar({ notifications }: { notifications?: ReactNode }) {
  const { t, locale, setLocale } = useI18n();
  const { theme, setTheme } = useTheme();
  const { setCommandOpen, inspectorOpen, setInspectorOpen, narrow, setNavOpen } = useShell();
  const current = findModuleByPath(useCurrentRoute().pathname);

  return (
    <header className="flex h-full items-center gap-3 border-b border-line-subtle bg-[color-mix(in_oklab,var(--color-bg-page)_70%,transparent)] px-3 backdrop-blur-[var(--blur-md)]">
      {narrow ? (
        <IconButton label={t("shell.openNav")} onClick={() => setNavOpen(true)}>
          <Menu aria-hidden className="size-4" />
        </IconButton>
      ) : null}
      <nav aria-label="breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
        {current ? (
          <>
            <span className="hidden text-fg-tertiary narrow:inline">{t(`nav.group.${current.group}` as Parameters<typeof t>[0])}</span>
            <span aria-hidden className="hidden text-fg-disabled narrow:inline">/</span>
            <span aria-current="page" className="truncate font-medium text-fg">{t(current.titleKey)}</span>
          </>
        ) : null}
      </nav>
      <div className="ml-auto flex items-center gap-1">
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="group mr-1 hidden h-8 w-64 items-center gap-2 rounded-md border border-line-subtle bg-surface px-2.5 text-sm text-fg-tertiary shadow-highlight transition-[border-color,color] duration-fast hover:border-line hover:text-fg-secondary compact:flex"
        >
          <Search aria-hidden className="size-3.5" />
          <span className="flex-1 text-left">{t("shell.search")}</span>
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </button>
        <span className="compact:hidden">
          <IconButton label={t("shell.search")} onClick={() => setCommandOpen(true)}>
            <Search aria-hidden className="size-4" />
          </IconButton>
        </span>
        {notifications}
        <DropdownMenu.Root>
          <Tooltip content={t("shell.language")} side="bottom">
            <DropdownMenu.Trigger aria-label={t("shell.language")} className="inline-flex h-8 items-center gap-1 rounded-sm px-2 text-xs text-fg-tertiary hover:bg-hover hover:text-fg">
              <Languages aria-hidden className="size-4" />
              <span className="font-mono">{locale === "zh-CN" ? "中" : "EN"}</span>
            </DropdownMenu.Trigger>
          </Tooltip>
          <Menu2>
            {LOCALES.map((l) => (
              <MenuItem key={l} selected={l === locale} onSelect={() => setLocale(l)}>
                {l === "zh-CN" ? "简体中文" : "English"}
              </MenuItem>
            ))}
          </Menu2>
        </DropdownMenu.Root>
        <DropdownMenu.Root>
          <Tooltip content={t("shell.theme")} side="bottom">
            <DropdownMenu.Trigger aria-label={t("shell.theme")} className="inline-flex size-8 items-center justify-center rounded-sm text-fg-tertiary hover:bg-hover hover:text-fg">
              {themeIcons[theme]}
            </DropdownMenu.Trigger>
          </Tooltip>
          <Menu2>
            {THEMES.map((name) => (
              <MenuItem key={name} selected={name === theme} onSelect={() => setTheme(name)} icon={themeIcons[name]}>
                {t(`shell.theme.${name}`)}
              </MenuItem>
            ))}
          </Menu2>
        </DropdownMenu.Root>
        <IconButton label={`${t("shell.toggleInspector")} · Ctrl .`} pressed={inspectorOpen} onClick={() => setInspectorOpen(!inspectorOpen)}>
          <PanelRight aria-hidden className="size-4" />
        </IconButton>
        <span aria-label={t("shell.account")} className="ml-1 inline-flex size-7 items-center justify-center rounded-full bg-[conic-gradient(from_200deg,var(--brand-contrail),var(--brand-mist),var(--brand-dawn),var(--brand-contrail))] p-px">
          <span className="flex size-full items-center justify-center rounded-full bg-raised font-display text-[11px] font-semibold text-fg">Z</span>
        </span>
      </div>
    </header>
  );
}

function Menu2({ children }: { children: ReactNode }) {
  return (
    <DropdownMenu.Portal>
      <DropdownMenu.Content align="end" sideOffset={6} className="z-(--z-popover) min-w-40 rounded-md border border-line bg-overlay p-1 shadow-overlay animate-pop-in">
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  );
}

function MenuItem({ children, selected, onSelect, icon }: { children: ReactNode; selected: boolean; onSelect: () => void; icon?: ReactNode }) {
  return (
    <DropdownMenu.Item onSelect={onSelect} className="flex h-8 cursor-default select-none items-center gap-2 rounded-sm px-2 text-sm text-fg outline-none data-[highlighted]:bg-hover">
      <span className="text-fg-tertiary">{icon}</span>
      <span className="flex-1">{children}</span>
      {selected ? <Check aria-hidden className="size-3.5 text-accent-fg" /> : null}
    </DropdownMenu.Item>
  );
}
