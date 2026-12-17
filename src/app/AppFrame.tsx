import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { parseBinding, useShortcut } from "../primitive/keyboard";
import { useSettingsState, useSettingValue } from "../settings";
import { useCurrentRoute, useNavigation } from "../routing";
import { describeCause, ModuleGate, useAccessState, useAccessStore, type OpName } from "../access";
import { useI18n } from "../i18n/i18n-context";
import { useTheme } from "../theme/theme-context";
import { THEMES } from "../theme/theme";
import { findModuleByPath, MODULES } from "../modules/registry";
import { AppShell } from "../layout/AppShell";
import { Sidebar } from "../layout/Sidebar";
import { Topbar } from "../layout/Topbar";
import { NotificationBell } from "../modules/notifications/NotificationBell";
import { StatusBar } from "../layout/StatusBar";
import { Inspector } from "../layout/Inspector";
import { useShell } from "../layout/shell-context";
import { AccountMenu, useSignedOutRedirect } from "../session";
import { CommandPalette } from "../components/composite/CommandPalette";
import type { Command } from "../components/composite/command-filter";

function ShellCommands() {
  const i18n = useI18n();
  const { t, locale, setLocale } = i18n;
  const { theme, setTheme } = useTheme();
  const { commandOpen, setCommandOpen, inspectorOpen, setInspectorOpen } = useShell();
  const { navigate } = useNavigation();
  const access = useAccessStore();
  const accessState = useAccessState();
  const commands = useMemo<Command[]>(() => {
    const navDenial = (op: OpName | null) => {
      if (op === null) return undefined;
      const a = access.availability({ op });
      return a.state === "unavailable" ? describeCause(a.cause, i18n) : undefined;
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

/** 用户自配的两键跳转（ui.shortcuts_go_to，默认空）：每条登记到唯一的快捷键分发器。 */
function GoToShortcut({ entry }: { entry: string }) {
  const { navigate } = useNavigation();
  const b = parseBinding(entry);
  const module = b ? MODULES.find((m) => m.id === b.target) : undefined;
  useShortcut("goto." + entry, module && b ? b.keys.join(" ") : null, () => {
    if (module) void navigate({ to: module.path });
  });
  return null;
}

function GoToShortcuts() {
  const entries = useSettingValue<readonly string[]>("ui.shortcuts_go_to", []);
  return entries.map((e) => <GoToShortcut key={e} entry={e} />);
}

/** 侧栏和详情面板的默认状态来自 ui.sidebar_collapsed / ui.inspector_open：设置第一次可用时应用一次，之后用户在本次会话里的开合不再被覆盖；详情面板默认关闭，所以只在配置为打开时才去开它（不然会把刚由详情页打开的面板关掉）。 */
function LayoutDefaults() {
  const { status } = useSettingsState();
  const collapsed = useSettingValue("ui.sidebar_collapsed", false);
  const inspector = useSettingValue("ui.inspector_open", false);
  const { setSidebarCollapsed, setInspectorOpen } = useShell();
  const applied = useRef(false);
  useEffect(() => {
    if (applied.current || status === "empty") return;
    applied.current = true;
    setSidebarCollapsed(collapsed);
    if (inspector) setInspectorOpen(true);
  }, [status, collapsed, inspector, setSidebarCollapsed, setInspectorOpen]);
  return null;
}

/** 外框布局（由 src/routing/routes/_shell.tsx 装配）：外框只渲染一次，页面切换只替换主区内容。 */
export function AppFrame({ children }: { children: ReactNode }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { pathname } = useCurrentRoute();
  const module = findModuleByPath(pathname);
  useSignedOutRedirect();
  return (
    <AppShell sidebar={<Sidebar />} topbar={<Topbar notifications={<NotificationBell />} account={<AccountMenu />} />} statusBar={<StatusBar />} inspector={<Inspector />} overlays={<><ShellCommands /><GoToShortcuts /><LayoutDefaults /></>} skipLabel={t("shell.skipToContent")} viewKey={module?.id}>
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
