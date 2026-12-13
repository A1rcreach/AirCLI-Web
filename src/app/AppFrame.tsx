import { useEffect, useMemo, type ReactNode } from "react";
import { createSequenceMatcher, parseBinding, type SequenceBinding } from "../primitive/keyboard/sequence";
import { useSettingValue } from "../settings";
import { useCurrentRoute, useNavigation } from "../routing";
import { describeCause, ModuleGate, useAccessState, useAccessStore } from "../access";
import { useI18n } from "../i18n/i18n-context";
import { useTheme } from "../theme/theme-context";
import { THEMES } from "../theme/theme";
import { findModuleByPath, MODULES } from "../modules/registry";
import { AppShell } from "../layout/AppShell";
import { Sidebar } from "../layout/Sidebar";
import { Topbar } from "../layout/Topbar";
import { StatusBar } from "../layout/StatusBar";
import { Inspector } from "../layout/Inspector";
import { useShell } from "../layout/shell-context";
import { CommandPalette } from "../components/composite/CommandPalette";
import type { Command } from "../components/composite/command-filter";

function ShellCommands() {
  const { t, locale, setLocale } = useI18n();
  const { theme, setTheme } = useTheme();
  const { commandOpen, setCommandOpen, inspectorOpen, setInspectorOpen } = useShell();
  const { navigate } = useNavigation();
  const access = useAccessStore();
  const accessState = useAccessState();
  const commands = useMemo<Command[]>(() => {
    const navDenial = (op: string | null) => {
      if (op === null) return undefined;
      const a = access.availability({ op });
      return a.state === "unavailable" ? describeCause(a.cause, t) : undefined;
    };
    return [
      ...MODULES.map((m) => ({
        id: `go-${m.id}`,
        label: t(m.titleKey),
        group: t("command.group.navigate"),
        keywords: [m.id, m.path],
        run: () => void navigate({ to: m.path }),
        disabledReason: navDenial(m.requires),
      })),
      {
        id: "theme",
        label: t("command.toggleTheme"),
        group: t("command.group.actions"),
        keywords: ["theme", "dark", "light"],
        run: () => setTheme(THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length] ?? "dark"),
      },
      { id: "locale", label: t("command.toggleLanguage"), group: t("command.group.actions"), keywords: ["language", "lang"], run: () => setLocale(locale === "zh-CN" ? "en" : "zh-CN") },
      { id: "inspector", label: t("command.toggleInspector"), group: t("command.group.actions"), keywords: ["inspector", "panel"], run: () => setInspectorOpen(!inspectorOpen) },
    ];
    // accessState 变化时重算导航条目的可用性
  }, [t, navigate, theme, setTheme, locale, setLocale, inspectorOpen, setInspectorOpen, access, accessState]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <CommandPalette
      open={commandOpen}
      onOpenChange={setCommandOpen}
      commands={commands}
      title={t("command.title")}
      placeholder={t("command.placeholder")}
      emptyText={t("command.empty")}
    />
  );
}

/** 用户自配的两键跳转（ui.shortcuts_go_to，默认空）：只在焦点不在输入控件、没有修饰键时生效。 */
function useGoToShortcuts() {
  const entries = useSettingValue<readonly string[]>("ui.shortcuts_go_to", []);
  const { navigate } = useNavigation();
  const { commandOpen } = useShell();
  useEffect(() => {
    const bindings = entries.map(parseBinding).filter((b): b is SequenceBinding => b !== null);
    if (bindings.length === 0 || commandOpen) return;
    const matcher = createSequenceMatcher(bindings);
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))) return;
      const target = matcher.feed(e.key, performance.now());
      const module = target ? MODULES.find((m) => m.id === target) : undefined;
      if (module) {
        e.preventDefault();
        void navigate({ to: module.path });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [entries, navigate, commandOpen]);
}

function GoToShortcuts() {
  useGoToShortcuts();
  return null;
}

/** 外框布局（由 src/routing/routes/_shell.tsx 装配）：外框只渲染一次，页面切换只替换主区内容。 */
export function AppFrame({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { pathname } = useCurrentRoute();
  const module = findModuleByPath(pathname);
  return (
    <AppShell sidebar={<Sidebar />} topbar={<Topbar />} statusBar={<StatusBar />} inspector={<Inspector />} overlays={<><ShellCommands /><GoToShortcuts /></>} skipLabel={t("shell.skipToContent")}>
      {module ? (
        <ModuleGate requires={module.requires} title={t(module.titleKey)}>
          {children}
        </ModuleGate>
      ) : (
        children
      )}
    </AppShell>
  );
}
