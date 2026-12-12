import { Outlet, useNavigate } from "react-router";
import { useMemo } from "react";
import { useI18n } from "../i18n/i18n-context";
import { useTheme } from "../theme/theme-context";
import { THEMES } from "../theme/theme";
import { MODULES } from "../modules/registry";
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
  const navigate = useNavigate();
  const commands = useMemo<Command[]>(
    () => [
      ...MODULES.map((m) => ({
        id: `go-${m.id}`,
        label: t(m.titleKey),
        group: t("command.group.navigate"),
        keywords: [m.id, m.path],
        run: () => navigate(m.path),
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
    ],
    [t, navigate, theme, setTheme, locale, setLocale, inspectorOpen, setInspectorOpen],
  );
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

/** 路由布局：外框只渲染一次，页面切换只替换主区内容。 */
export function AppFrame() {
  const { t } = useI18n();
  return (
    <AppShell sidebar={<Sidebar />} topbar={<Topbar />} statusBar={<StatusBar />} inspector={<Inspector />} overlays={<ShellCommands />} skipLabel={t("shell.skipToContent")}>
      <Outlet />
    </AppShell>
  );
}
