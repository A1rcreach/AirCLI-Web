import { DropdownMenu } from "radix-ui";
import { Search, PanelRight, Menu, Moon, Sun, Sparkles, Languages, Check, MoreHorizontal } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { useI18n } from "../i18n/i18n-context";
import { useTheme } from "../theme/theme-context";
import { THEMES, type ThemeName } from "../theme/theme";
import { LOCALES } from "../i18n/locale";
import { findModuleByPath } from "../modules/registry";
import { Kbd } from "../components/base/Kbd";
import { Tooltip } from "../components/base/Tooltip";
import { useShell } from "./shell-context";
import { AppLink, useCurrentRoute } from "../routing";
import { NodeSwitcher } from "./NodeSwitcher";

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
        className="inline-flex size-10 items-center justify-center rounded-md text-fg-tertiary transition-colors duration-fast hover:bg-hover hover:text-fg aria-pressed:bg-pressed aria-pressed:text-fg narrow:size-8 narrow:rounded-sm"
      >
        {children}
      </button>
    </Tooltip>
  );
}

/** 顶栏：面包屑、命令面板入口、详情面板开关、主题与语言。
 * 手机上只保留汉堡、当前页、搜索、通知、账号；语言 / 主题 / 检查器进「更多」菜单，避免一排小图标挤成一团。 */
export function Topbar({ notifications, account }: { notifications?: ReactNode; account?: ReactNode }) {
  const { t, locale, setLocale } = useI18n();
  const { theme, setTheme } = useTheme();
  const { setCommandOpen, inspectorOpen, setInspectorOpen, narrow, setNavOpen } = useShell();
  const { pathname } = useCurrentRoute();
  const current = findModuleByPath(pathname);
  const subSegments = useMemo(() => {
    if (!current) return [];
    const rest = pathname.slice(current.path.length).replace(/^\/+/, "");
    return rest ? rest.split("/").map((s) => decodeURIComponent(s)) : [];
  }, [current, pathname]);

  return (
    <header className="flex h-full items-center gap-2 border-b border-line-subtle px-2 narrow:gap-3 narrow:border-b-0 narrow:px-3 narrow:pl-1">
      {narrow ? (
        <IconButton label={t("shell.openNav")} onClick={() => setNavOpen(true)}>
          <Menu aria-hidden className="size-4" />
        </IconButton>
      ) : null}
      <nav aria-label="breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
        {current ? (
          <>
            <span className="hidden text-fg-tertiary narrow:inline">{t(`nav.group.${current.group}` as Parameters<typeof t>[0])}</span>
            <span aria-hidden className="hidden text-fg-disabled narrow:inline">/</span>
            {subSegments.length > 0 ? (
              <AppLink to={current.path} className="truncate text-fg-secondary transition-colors hover:text-fg">
                {t(current.titleKey)}
              </AppLink>
            ) : (
              <span aria-current="page" className="truncate font-medium text-fg">
                {t(current.titleKey)}
              </span>
            )}
            {subSegments.map((seg, idx) => {
              const isLast = idx === subSegments.length - 1;
              return (
                <span key={`${seg}-${idx}`} className="flex min-w-0 items-center gap-1.5">
                  <span aria-hidden className="text-fg-disabled">/</span>
                  <span
                    aria-current={isLast ? "page" : undefined}
                    className={isLast ? "truncate font-medium text-fg" : "truncate text-fg-secondary"}
                  >
                    {seg}
                  </span>
                </span>
              );
            })}
          </>
        ) : null}
      </nav>
      <div className="hidden narrow:flex">
        <NodeSwitcher />
      </div>
      <div className="ml-auto flex items-center gap-0.5 narrow:gap-1">
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="group mr-1 hidden h-8 w-64 items-center gap-2 rounded-lg border border-line-subtle bg-(--stage-bg) px-2.5 text-sm text-fg-tertiary shadow-highlight transition-[border-color,color] duration-fast hover:border-line hover:text-fg-secondary compact:flex"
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
        {/* 宽屏（≥960）：语言、主题、检查器各自一枚；手机竖屏与横屏一律收进「更多」，所有页面同一套规则 */}
        <span className="hidden items-center gap-1 compact:flex">
          <LanguageMenu locale={locale} setLocale={setLocale} label={t("shell.language")} />
          <ThemeMenu theme={theme} setTheme={setTheme} label={t("shell.theme")} t={t} />
          <IconButton label={`${t("shell.toggleInspector")} · Ctrl .`} pressed={inspectorOpen} onClick={() => setInspectorOpen(!inspectorOpen)}>
            <PanelRight aria-hidden className="size-4" />
          </IconButton>
        </span>
        <span className="compact:hidden">
          <MoreMenu
            locale={locale}
            setLocale={setLocale}
            theme={theme}
            setTheme={setTheme}
            inspectorOpen={inspectorOpen}
            setInspectorOpen={setInspectorOpen}
            t={t}
          />
        </span>
        {account}
      </div>
    </header>
  );
}

function LanguageMenu({ locale, setLocale, label }: { locale: string; setLocale: (l: (typeof LOCALES)[number]) => void; label: string }) {
  return (
    <DropdownMenu.Root>
      <Tooltip content={label} side="bottom">
        <DropdownMenu.Trigger aria-label={label} className="inline-flex h-8 items-center gap-1 rounded-sm px-2 text-xs text-fg-tertiary hover:bg-hover hover:text-fg">
          <Languages aria-hidden className="size-4" />
          <span className="font-mono">{locale === "zh-CN" ? "中" : "EN"}</span>
        </DropdownMenu.Trigger>
      </Tooltip>
      <MenuContent>
        {LOCALES.map((l) => (
          <MenuItem key={l} selected={l === locale} onSelect={() => setLocale(l)}>
            {l === "zh-CN" ? "简体中文" : "English"}
          </MenuItem>
        ))}
      </MenuContent>
    </DropdownMenu.Root>
  );
}

function ThemeMenu({ theme, setTheme, label, t }: { theme: ThemeName; setTheme: (t: ThemeName) => void; label: string; t: (k: Parameters<ReturnType<typeof useI18n>["t"]>[0]) => string }) {
  return (
    <DropdownMenu.Root>
      <Tooltip content={label} side="bottom">
        <DropdownMenu.Trigger aria-label={label} className="inline-flex size-8 items-center justify-center rounded-sm text-fg-tertiary hover:bg-hover hover:text-fg">
          {themeIcons[theme]}
        </DropdownMenu.Trigger>
      </Tooltip>
      <MenuContent>
        {THEMES.map((name) => (
          <MenuItem key={name} selected={name === theme} onSelect={() => setTheme(name)} icon={themeIcons[name]}>
            {t(`shell.theme.${name}` as Parameters<typeof t>[0])}
          </MenuItem>
        ))}
      </MenuContent>
    </DropdownMenu.Root>
  );
}

function MoreMenu({
  locale,
  setLocale,
  theme,
  setTheme,
  inspectorOpen,
  setInspectorOpen,
  t,
}: {
  locale: (typeof LOCALES)[number];
  setLocale: (l: (typeof LOCALES)[number]) => void;
  theme: ThemeName;
  setTheme: (t: ThemeName) => void;
  inspectorOpen: boolean;
  setInspectorOpen: (v: boolean) => void;
  t: ReturnType<typeof useI18n>["t"];
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger aria-label={t("shell.more")} className="inline-flex size-10 items-center justify-center rounded-md text-fg-tertiary hover:bg-hover hover:text-fg">
        <MoreHorizontal aria-hidden className="size-4" />
      </DropdownMenu.Trigger>
      <MenuContent>
        <MenuItem selected={false} onSelect={() => setInspectorOpen(!inspectorOpen)} icon={<PanelRight aria-hidden className="size-4" />}>
          {t("shell.toggleInspector")}
        </MenuItem>
        {LOCALES.map((l) => (
          <MenuItem key={l} selected={l === locale} onSelect={() => setLocale(l)} icon={<Languages aria-hidden className="size-4" />}>
            {l === "zh-CN" ? "简体中文" : "English"}
          </MenuItem>
        ))}
        {THEMES.map((name) => (
          <MenuItem key={name} selected={name === theme} onSelect={() => setTheme(name)} icon={themeIcons[name]}>
            {t(`shell.theme.${name}` as Parameters<typeof t>[0])}
          </MenuItem>
        ))}
      </MenuContent>
    </DropdownMenu.Root>
  );
}

function MenuContent({ children }: { children: ReactNode }) {
  return (
    <DropdownMenu.Portal>
      <DropdownMenu.Content align="end" sideOffset={6} className="z-(--z-popover) min-w-44 origin-(--radix-dropdown-menu-content-transform-origin) rounded-lg border border-(--overlay-border) bg-(--overlay-bg) p-1 shadow-(--overlay-shadow) backdrop-blur-(--surface-blur) animate-pop-in">
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  );
}

function MenuItem({ children, selected, onSelect, icon }: { children: ReactNode; selected: boolean; onSelect: () => void; icon?: ReactNode }) {
  return (
    <DropdownMenu.Item onSelect={onSelect} className="flex h-10 cursor-default select-none items-center gap-2 rounded-md px-2 text-sm text-fg outline-none transition-colors duration-instant data-[highlighted]:bg-hover narrow:h-8">
      <span className="text-fg-tertiary">{icon}</span>
      <span className="flex-1">{children}</span>
      {selected ? <Check aria-hidden className="size-3.5 text-accent-fg" /> : null}
    </DropdownMenu.Item>
  );
}
