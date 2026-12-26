import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { parseBinding, useShortcut } from "../primitive/keyboard";
import { recordRecent, type NavShortcutKind } from "./nav-memory";
import { useNarrowViewport } from "../primitive/viewport";
import { useSettingsState, useSettingValue } from "../settings";
import {
  parseAppScope,
  useCurrentRoute,
  useNavigation,
  type AppScope,
} from "../navigation";
import { LOCAL_HOST_ID } from "../primitive/local-host";
import { ModuleGate } from "../layout/ModuleGate";
import { describeCause, useAccessState, useAccessStore, type OpName } from "../access";
import { useI18n } from "../i18n/i18n-context";
import { useNodeScope } from "../node-scope";
import { getModuleById, MODULES } from "../modules/registry";
import type { ModuleManifest } from "../modules/module-manifest";
import { AppShell } from "../layout/AppShell";
import { Sidebar } from "../layout/Sidebar";
import { Topbar } from "../layout/Topbar";
import { NotificationBell } from "../modules/notifications/NotificationBell";
import { StatusBar } from "../layout/StatusBar";
import { Inspector } from "../layout/Inspector";
import { useShell } from "../layout/shell-context";
import { useSignedOutRedirect } from "../session";
import { AccountMenu } from "../domain-ui/session/AccountMenu";
import { useAppClient, queryKeys } from "../api";
import { useEventStream } from "../events";
import { useRegisteredCommands } from "../primitive/command-bus";
import type { NodeInfo } from "../contract/contract";
import { ShellCommands } from "./ShellCommands";
import {
  matchNavPath,
  projectAccountMenu,
  projectBreadcrumbs,
  projectGlobalNav,
  projectSidebarSections,
} from "./navigation";

function describeCurrentEntry(
  pathname: string,
  module: ModuleManifest | undefined,
  moduleTitle: string | undefined,
): { path: string; label: string; moduleId?: string; kind: NavShortcutKind } | undefined {
  if (!pathname || pathname === "/login") return undefined;
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0) return undefined;
  if (parts[0] === "hosts" && parts[1]) {
    if (parts[2] === "services" && parts[3] && parts[3] !== "new" && parts[3] !== "adopt") {
      return { path: pathname, label: decodeURIComponent(parts[3]), moduleId: "services", kind: "service" };
    }
    if (parts[2] === "certificates" && parts[3]) {
      return { path: pathname, label: decodeURIComponent(parts[3]), moduleId: "certificates", kind: "cert" };
    }
    if (parts[2] === "sites" && parts[3]) {
      return { path: pathname, label: decodeURIComponent(parts[3]), moduleId: "sites", kind: "site" };
    }
  }
  if (module && moduleTitle) {
    return { path: pathname, label: moduleTitle, moduleId: module.id, kind: "module" };
  }
  return undefined;
}

/**
 * URL → NodeScope 单向同步：
 * - /hosts/<hostId>：若 hostId === LOCAL_HOST_ID 或等于本机 Hub 的 node_id，重置为空（本机路由），否则定向到该远端节点；
 * - 全局态 / 治理态 / 个人态：始终重置为空（Hub 视角）。
 *
 * 用 layout effect 而非 passive effect：layout effect 按子 → 父顺序执行，AppFrame 的同步早于子树的 passive effect；
 * 子组件在 passive effect 里发起的宿主机域请求（React Query、流订阅）在调用同步时刻锁定 nodeId，因此已对应当前 URL。
 * 放在 passive effect 里会晚于子组件 effect，切页或刷新后首轮请求可能仍带着上一个（或 sessionStorage 里残留的）Spoke。
 * layout effect 也在浏览器绘制前完成，订阅者随之重渲染，不会把旧节点画到屏幕上。
 */
function useSyncNodeScopeFromRoute(scope: AppScope, nodes: readonly NodeInfo[], hubNodeId: string | undefined, hubKnown: boolean) {
  const { setNode, resetNode } = useNodeScope();
  const hostId = scope.kind === "host" ? scope.hostId : null;
  const matchedName = useMemo(() => {
    if (!hostId) return undefined;
    return nodes.find((n) => n.id === hostId)?.name;
  }, [hostId, nodes]);

  useLayoutEffect(() => {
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
 * 统一声明式导航树驱动的四态外框装配（由 src/routing/routes/_shell.tsx 挂载）：
 * - 全局态（global）：无左侧栏，顶栏呈现首页 / 大盘 / 平台治理；
 * - 单机态（host）：顶栏呈现 HostSwitcher + 多层面包屑，左侧呈现单机静态分组侧栏；
 * - 治理态（governance）：顶栏呈现多层面包屑，左侧呈现身份/SSO/安全/运维/平台设置分组侧栏；
 * - 个人态（account）：顶栏呈现多层面包屑，左侧呈现个人偏好分类与账户工具侧栏。
 */
export function AppFrame({ children }: { children: ReactNode }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { pathname } = useCurrentRoute();
  const scope = useMemo(() => parseAppScope(pathname), [pathname]);
  const navMatch = useMemo(() => matchNavPath(pathname), [pathname]);
  const module = navMatch.moduleId ? getModuleById(navMatch.moduleId) : undefined;
  const access = useAccessStore();
  const accessState = useAccessState();
  const settingsState = useSettingsState();
  const nodeScope = useNodeScope();
  const events = useEventStream();
  const client = useAppClient();
  useSignedOutRedirect();

  const canListNodes = Boolean(accessState.snapshot?.ops.get("node.list")?.allow);
  const { data: directoryNodes = [] } = useQuery<NodeInfo[]>({
    queryKey: queryKeys.hub.fleet.directory,
    queryFn: async () => (await client.call("node.list")).nodes ?? [],
    enabled: canListNodes,
    staleTime: 30_000,
  });
  const { data: hubStatus, isSuccess: hubSucceeded } = useQuery({
    queryKey: queryKeys.hub.fleet.hubStatusRaw,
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
      if (a.state !== "unavailable") return undefined;
      return describeCause(a.cause, i18n);
    },
    [access, accessState, i18n],
  );

  const globalNav = useMemo(
    () => projectGlobalNav({ pathname, translate: t, navDenial: denialOf }),
    [pathname, t, denialOf],
  );

  const sidebarSections = useMemo(
    () =>
      projectSidebarSections({
        pathname,
        scope,
        translate: t,
        navDenial: denialOf,
        catalog: settingsState.catalog,
        locale: i18n.locale,
      }),
    [pathname, scope, t, denialOf, settingsState.catalog, i18n.locale],
  );

  const accountMenuItems = useMemo(() => projectAccountMenu({ translate: t }), [t]);

  const breadcrumbs = useMemo(
    () =>
      projectBreadcrumbs(pathname, {
        translate: t,
        navDenial: denialOf,
        catalog: settingsState.catalog,
        locale: i18n.locale,
      }),
    [pathname, t, denialOf, settingsState.catalog, i18n.locale],
  );

  const hostDisplayName = useMemo(() => {
    if (scope.kind !== "host") return undefined;
    if (scope.hostId === LOCAL_HOST_ID) return t("shell.host.localHost");
    return directoryNodes.find((n) => n.id === scope.hostId)?.name || scope.hostId;
  }, [scope, directoryNodes, t]);

  const scopeLabel =
    scope.kind === "host"
      ? hostDisplayName
      : scope.kind === "governance"
        ? t("nav.global.governance")
        : scope.kind === "account"
          ? t("nav.account.scope")
          : undefined;

  const hasSidebar = scope.kind !== "global";

  const sidebarNode = hasSidebar ? (
    <Sidebar sections={sidebarSections} ariaLabel={scopeLabel ?? "AirCreach"} />
  ) : undefined;

  const drawerSidebarNode = hasSidebar ? (
    <Sidebar sections={sidebarSections} drawerScopeLabel={scopeLabel} ariaLabel={scopeLabel ?? "AirCreach"} drawer />
  ) : undefined;

  const activeHostId = scope.kind === "host" ? scope.hostId : LOCAL_HOST_ID;

  const viewKey =
    scope.kind === "host"
      ? `host:${scope.hostId}:${scope.section}`
      : scope.kind === "account"
        ? `account:${scope.section}:${scope.category ?? ""}`
        : scope.kind === "governance"
          ? `governance:${scope.section}:${scope.category ?? ""}`
          : module?.id;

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
          breadcrumbs={breadcrumbs}
          hasSidebar={hasSidebar}
          notifications={<NotificationBell />}
          account={<AccountMenu items={accountMenuItems} />}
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
      viewKey={viewKey}
    >
      {module ? (
        <ModuleGate requires={navMatch.requires} resource={navMatch.resource} title={t(module.titleKey)}>
          {children}
        </ModuleGate>
      ) : (
        children
      )}
    </AppShell>
  );
}
