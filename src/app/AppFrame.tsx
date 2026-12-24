import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { parseBinding, useShortcut } from "../primitive/keyboard";
import { recordRecent, type NavShortcutKind } from "./nav-memory";
import { useNarrowViewport } from "../primitive/viewport";
import { useSettingsState, useSettingValue } from "../settings";
import {
  LOCAL_HOST_ID,
  parseAppScope,
  useCurrentRoute,
  useNavigation,
  type AppScope,
} from "../routing";
import { ModuleGate } from "../layout/ModuleGate";
import { describeCause, useAccessState, useAccessStore, type OpName } from "../access";
import { useI18n } from "../i18n/i18n-context";
import { useNodeScope } from "../node-scope";
import {
  findModuleByPath,
  GLOBAL_NAV,
  GOVERNANCE_NAV_SECTIONS,
  HOST_NAV_SECTIONS,
  MODULES,
} from "../modules/registry";
import { buildAccountNavSections } from "../modules/account/public";
import type { ModuleManifest } from "../modules/module-manifest";
import { AppShell } from "../layout/AppShell";
import { Sidebar } from "../layout/Sidebar";
import { Topbar } from "../layout/Topbar";
import type { GlobalNavItem, NavSection } from "../layout/nav-types";
import { NotificationBell } from "../modules/notifications/NotificationBell";
import { StatusBar } from "../layout/StatusBar";
import { Inspector } from "../layout/Inspector";
import { useShell } from "../layout/shell-context";
import { useSignedOutRedirect } from "../session";
import { AccountMenu } from "../session/AccountMenu";
import { useAppClient, queryKeys } from "../api";
import { useEventStream } from "../events";
import { useRegisteredCommands } from "../primitive/command-bus";
import type { NodeInfo } from "../contract/contract";
import { ShellCommands } from "./ShellCommands";

function resolveModuleGate(pathname: string, scope: ReturnType<typeof parseAppScope>, module: { id: string; path: string; requires: OpName | null; resolveGate?: (segments: readonly string[]) => { requires: OpName | null; resource?: string } | null }): { requires: OpName | null; resource?: string } {
  if (scope.kind === "host") {
    if (module.id === "nodes") {
      if (scope.section === "sync") return { requires: "node.sync.list" };
      if (scope.section === "restore") return { requires: "node.restore.list" };
      return { requires: null };
    }
    if (module.id === "discovery" && scope.section === "alerts") {
      return { requires: "service.monitor.alerts" };
    }
  }
  if (scope.kind === "governance") {
    if (module.id === "audit" && pathname.startsWith("/governance/audit/exec")) {
      return { requires: "audit.exec.list" };
    }
    if (module.id === "identity") {
      if (scope.section === "identityTokens") return { requires: "identity.token.list" };
      if (scope.section === "identityCredentials") return { requires: "cert.remote_cli.list" };
    }
    if (module.id === "sso" && scope.section === "ssoOidc") {
      return { requires: "sso.oidc.client.list" };
    }
  }
  if (!module.resolveGate) return { requires: module.requires };
  let segments: string[];
  if (scope.kind === "host") {
    segments = scope.subpath.split("/").filter(Boolean).slice(1).map(safeDecode);
  } else {
    const baseParts = module.path.split("/").filter(Boolean).slice(0, 2);
    const pathParts = pathname.split("/").filter(Boolean);
    const start = baseParts.every((seg, i) => pathParts[i] === seg) ? baseParts.length : 0;
    segments = pathParts.slice(start).map(safeDecode);
  }
  return module.resolveGate(segments) ?? { requires: module.requires };
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function describeCurrentEntry(
  pathname: string,
  module: ModuleManifest | undefined,
  moduleTitle: string | undefined,
): { path: string; label: string; moduleId?: string; kind: NavShortcutKind } | undefined {
  if (!pathname || pathname === "/") return undefined;
  const scope = parseAppScope(pathname);
  if (scope.kind === "host") {
    const subParts = scope.subpath.split("/").filter(Boolean);
    if (subParts.length === 0) {
      return { path: pathname, label: scope.hostId, moduleId: "nodes", kind: "host" };
    }
    if (subParts[0] === "services" && subParts[1] && !["new", "adopt"].includes(subParts[1])) {
      return { path: pathname, label: safeDecode(subParts[1]), moduleId: "services", kind: "service" };
    }
    if (subParts[0] === "certificates" && subParts[1]) {
      return { path: pathname, label: safeDecode(subParts[1]), moduleId: "certificates", kind: "cert" };
    }
    if (subParts[0] === "sites" && subParts[1]) {
      return { path: pathname, label: safeDecode(subParts[1]), moduleId: "sites", kind: "site" };
    }
  }
  if (module && moduleTitle) {
    return { path: pathname, label: moduleTitle, moduleId: module.id, kind: "module" };
  }
  return undefined;
}

/**
 * URL 即作用域：进入 /hosts/$hostId/... 自动同步 NodeScope；
 * $hostId === "local" 或匹配本机 Hub ID 时映射为本地主机；离开单机态恢复安全默认。
 */
function useSyncNodeScopeFromRoute(scope: AppScope, nodes: readonly NodeInfo[], hubNodeId: string | undefined, hubKnown: boolean) {
  const { setNode, resetNode } = useNodeScope();
  const hostId = scope.kind === "host" ? scope.hostId : null;
  const matchedName = useMemo(() => {
    if (!hostId) return undefined;
    return nodes.find((n) => n.id === hostId)?.name;
  }, [hostId, nodes]);

  useEffect(() => {
    if (!hostId || hostId === LOCAL_HOST_ID || (hubNodeId && hostId === hubNodeId)) {
      resetNode();
      return;
    }
    if (!hubKnown) {
      resetNode();
      return;
    }
    setNode(hostId, matchedName || hostId);
  }, [hostId, hubNodeId, hubKnown, matchedName, resetNode, setNode]);
}

// 命令面板按需加载：未打开过之前不进入根壳 chunk
const LazyCommandPalette = lazy(() =>
  import("../components/composite/CommandPalette").then((m) => ({ default: m.CommandPalette })),
);

function CommandPaletteHost() {
  const { t } = useI18n();
  const { commandOpen, setCommandOpen } = useShell();
  const narrow = useNarrowViewport();
  const commands = useRegisteredCommands();
  const [everOpened, setEverOpened] = useState(commandOpen);
  if (commandOpen && !everOpened) setEverOpened(true);
  if (!everOpened && !commandOpen) return null;
  return (
    <Suspense fallback={null}>
      <LazyCommandPalette
        open={commandOpen}
        onOpenChange={setCommandOpen}
        commands={commands}
        title={t("command.title")}
        placeholder={narrow ? t("command.placeholder.compact") : t("command.placeholder.rich")}
        emptyText={t("command.empty")}
      />
    </Suspense>
  );
}

function GoToShortcut({ entry, hostId }: { entry: string; hostId: string }) {
  const { navigate } = useNavigation();
  const b = parseBinding(entry);
  const module = b ? MODULES.find((m) => m.id === b.target) : undefined;
  useShortcut("goto." + entry, module && b ? b.keys.join(" ") : null, () => {
    if (!module) return;
    void navigate({
      to: module.path,
      params: module.path.includes("$hostId") ? { hostId } : undefined,
    });
  });
  return null;
}

function GoToShortcuts({ hostId }: { hostId: string }) {
  const entries = useSettingValue<readonly string[]>("ui.shortcuts_go_to", []);
  return entries.map((e) => <GoToShortcut key={e} entry={e} hostId={hostId} />);
}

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

/**
 * 双态作用域外框装配（由 src/routing/routes/_shell.tsx 挂载）：
 * - 全局态（global）：彻底无常驻左侧边栏，顶栏呈现总览 / 大盘 / 平台治理；
 * - 单机态（host）：顶栏呈现快速切主机锚点，左侧呈现单层静态分组单机侧栏，并自动同步 NodeScope；
 * - 治理态（governance）：顶栏返回锚点 + 左侧 4 组 10 项治理目录。
 */
export function AppFrame({ children }: { children: ReactNode }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { pathname } = useCurrentRoute();
  const scope = useMemo(() => parseAppScope(pathname), [pathname]);
  const access = useAccessStore();
  const accessState = useAccessState();
  const settingsState = useSettingsState();
  const nodeScope = useNodeScope();
  const events = useEventStream();
  const client = useAppClient();
  const module = findModuleByPath(pathname);
  useSignedOutRedirect();

  const canListNodes = Boolean(accessState.snapshot?.ops.get("node.list")?.allow);
  const { data: directoryNodes = [] } = useQuery<NodeInfo[]>({
    queryKey: queryKeys.hub.nodes.directory,
    queryFn: async () => (await client.call("node.list")).nodes ?? [],
    enabled: canListNodes,
    staleTime: 30_000,
  });
  const { data: hubStatus, isSuccess: hubSucceeded } = useQuery({
    queryKey: queryKeys.hub.nodes.hubStatusRaw,
    queryFn: () => client.call("node.hub.status"),
    enabled: canListNodes,
    staleTime: 60_000,
  });

  useSyncNodeScopeFromRoute(scope, directoryNodes, hubStatus?.node_id, !canListNodes || hubSucceeded);

  useEffect(() => {
    access.setNode(scope.kind === "host" ? (nodeScope.nodeId ?? "") : "");
  }, [access, scope.kind, nodeScope.nodeId]);

  useEffect(() => {
    events.reconnect();
  }, [events, nodeScope.nodeId]);

  const currentEntry = useMemo(
    () => describeCurrentEntry(pathname, module, module ? t(module.titleKey) : undefined),
    [pathname, module, t],
  );

  useEffect(() => {
    if (!currentEntry) return;
    recordRecent(currentEntry);
  }, [currentEntry]);

  const denialOf = useCallback(
    (op: OpName | null) => {
      void accessState;
      if (op === null) return undefined;
      const a = access.availability({ op });
      return a.state === "unavailable" ? describeCause(a.cause, i18n) : undefined;
    },
    [access, accessState, i18n],
  );

  const globalNav = useMemo<GlobalNavItem[]>(() => {
    return GLOBAL_NAV.map((item) => ({
      id: item.id,
      path: item.path,
      title: t(item.titleKey),
      active:
        (item.id === "overview" && (pathname === "/" || pathname.startsWith("/overview"))) ||
        (item.id === "dashboard" && pathname.startsWith("/dashboard")) ||
        (item.id === "governance" && scope.kind === "governance"),
      disabledReason: denialOf(item.requires),
    }));
  }, [denialOf, pathname, scope.kind, t]);

  const hostNavSections = useMemo<NavSection[]>(() => {
    if (scope.kind !== "host") return [];
    return HOST_NAV_SECTIONS.map((section) => ({
      id: section.id,
      title: section.titleKey ? t(section.titleKey) : undefined,
      items: section.items.map((item) => ({
        id: item.id,
        path: item.path,
        params: { hostId: scope.hostId },
        exact: item.id === "overview",
        title: t(item.titleKey),
        icon: item.icon,
        active: scope.section === item.id,
        disabledReason: denialOf(item.requires),
      })),
    }));
  }, [denialOf, scope, t]);

  const governanceNavSections = useMemo<NavSection[]>(() => {
    if (scope.kind !== "governance") return [];
    return GOVERNANCE_NAV_SECTIONS.map((section) => ({
      id: section.id,
      title: section.titleKey ? t(section.titleKey) : undefined,
      items: section.items.map((item) => ({
        id: item.id,
        path: item.path,
        title: t(item.titleKey),
        icon: item.icon,
        active: scope.section === item.id,
        disabledReason: denialOf(item.requires),
      })),
    }));
  }, [denialOf, scope, t]);

  const accountNavSections = useMemo<NavSection[]>(() => {
    if (scope.kind !== "account") return [];
    return buildAccountNavSections({
      catalog: settingsState.catalog,
      locale: i18n.locale,
      activeSection: scope.section,
      activeCategory: scope.category,
      groupLabels: {
        preferences: t("nav.account.group.preferences"),
        account: t("nav.account.group.security"),
        settingsFallback: t("nav.account.settings"),
      },
      translate: t,
    });
  }, [i18n.locale, scope, settingsState.catalog, t]);

  const hostDisplayName = useMemo(() => {
    if (scope.kind !== "host") return undefined;
    const direct = directoryNodes.find((n) => n.id === scope.hostId);
    if (direct) return direct.name || direct.id;
    if (scope.hostId === LOCAL_HOST_ID) {
      const localHub = directoryNodes.find(
        (n) => n.labels?.role === "hub" || (hubStatus?.node_id && n.id === hubStatus.node_id),
      );
      return localHub?.name || t("shell.host.localHost");
    }
    return scope.hostId;
  }, [directoryNodes, hubStatus, scope, t]);

  const sidebarNode =
    scope.kind === "host" ? (
      <Sidebar sections={hostNavSections} eyebrow={hostDisplayName} ariaLabel={hostDisplayName ?? "AirCreach"} />
    ) : scope.kind === "governance" ? (
      <Sidebar sections={governanceNavSections} eyebrow={t("nav.global.governance")} ariaLabel={t("nav.global.governance")} />
    ) : scope.kind === "account" ? (
      <Sidebar sections={accountNavSections} eyebrow={t("nav.account.scope")} ariaLabel={t("nav.account.scope")} />
    ) : undefined;

  const drawerSidebarNode =
    scope.kind === "host" ? (
      <Sidebar sections={hostNavSections} eyebrow={hostDisplayName} ariaLabel={hostDisplayName ?? "AirCreach"} drawer />
    ) : scope.kind === "governance" ? (
      <Sidebar sections={governanceNavSections} eyebrow={t("nav.global.governance")} ariaLabel={t("nav.global.governance")} drawer />
    ) : scope.kind === "account" ? (
      <Sidebar sections={accountNavSections} eyebrow={t("nav.account.scope")} ariaLabel={t("nav.account.scope")} drawer />
    ) : undefined;

  const activeHostId = scope.kind === "host" ? scope.hostId : LOCAL_HOST_ID;

  return (
    <AppShell
      scope={scope.kind}
      sidebar={sidebarNode}
      drawerSidebar={drawerSidebarNode}
      topbar={
        <Topbar
          scope={scope.kind}
          globalNav={globalNav}
          hostId={scope.kind === "host" ? scope.hostId : undefined}
          hasSidebar={Boolean(sidebarNode)}
          notifications={<NotificationBell />}
          account={<AccountMenu />}
        />
      }
      statusBar={<StatusBar />}
      inspector={<Inspector />}
      overlays={
        <>
          <ShellCommands scope={scope} currentEntry={currentEntry} />
          <CommandPaletteHost />
          <GoToShortcuts hostId={activeHostId} />
          <LayoutDefaults />
        </>
      }
      skipLabel={t("shell.skipToContent")}
      viewKey={
        scope.kind === "host"
          ? `host:${scope.hostId}:${scope.section}`
          : scope.kind === "account"
            ? `account:${scope.section}:${scope.category ?? ""}`
            : module?.id
      }
    >
      {module ? (
        (() => {
          const gate = resolveModuleGate(pathname, scope, module);
          return (
            <ModuleGate requires={gate.requires} resource={gate.resource} title={t(module.titleKey)}>
              {children}
            </ModuleGate>
          );
        })()
      ) : (
        children
      )}
    </AppShell>
  );
}
