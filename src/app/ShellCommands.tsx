import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
    togglePin,
  usePinnedNav,
  useRecentNav,
  type NavShortcutKind,
} from "../primitive/nav-memory";
import { useSoundscape } from "../primitive/soundscape";
import { updatePerfPrefs, usePerfPrefs } from "../primitive/perf";
import {
  LOCAL_HOST_ID,
  switchHostPath,
  useCurrentRoute,
  useNavigation,
  type AppScope,
} from "../routing";
import { describeCause, useAccessState, useAccessStore, type OpName } from "../access";
import { useI18n } from "../i18n/i18n-context";
import { useTheme } from "../theme/theme-context";
import { THEMES, type ThemeName } from "../theme/theme";
import { useNodeScope } from "../node-scope";
import { useSources } from "./sources-context";
import { MODULES } from "../modules/registry";
import type { Service } from "../modules/services/source";
import type { NodeRecord } from "../modules/nodes/source";
import type { SiteCert } from "../modules/certificates/source";
import type { GatewaySite } from "../modules/sites/source";
import { useShell } from "../layout/shell-context";
import { queryKeys } from "../api";
import { useRegisterCommands, type Command } from "../primitive/command-bus";
import { tKey } from "../i18n/locale";

export function ShellCommands({
  scope,
  currentEntry,
}: {
  scope: AppScope;
  currentEntry?: { path: string; label: string; moduleId?: string; kind: NavShortcutKind };
}) {
  const i18n = useI18n();
  const { t, locale, setLocale } = i18n;
  const { theme, setTheme } = useTheme();
  const {
    commandOpen,
    inspectorOpen,
    setInspectorOpen,
    sidebarCollapsed,
    setSidebarCollapsed,
  } = useShell();
  const { pathname } = useCurrentRoute();
  const { navigate, navigatePath } = useNavigation();
  const access = useAccessStore();
  const accessState = useAccessState();
  const sources = useSources();
  const { nodeId } = useNodeScope();
  const qc = useQueryClient();
  const pinned = usePinnedNav();
  const recent = useRecentNav();
  const { enabled: soundEnabled, setEnabled: setSoundscapeEnabled } = useSoundscape();
  const { hudEnabled: perfHudEnabled } = usePerfPrefs();

  const activeHostId = scope.kind === "host" ? scope.hostId : LOCAL_HOST_ID;

  const canServices = access.availability({ op: "service.list" }).state === "available";
  const canNodes = access.availability({ op: "node.list" }).state === "available";
  const canCerts = access.availability({ op: "cert.list" }).state === "available";
  const canSites = access.availability({ op: "gateway.site.list" }).state === "available";

  const servicesQuery = useQuery<readonly Service[]>({
    queryKey: queryKeys.host.services.list(nodeId),
    queryFn: ({ signal }) => sources.services.list(signal),
    enabled: commandOpen && canServices,
    staleTime: 30_000,
    retry: false,
  });
  const nodesQuery = useQuery<readonly NodeRecord[]>({
    queryKey: queryKeys.hub.nodes.list,
    queryFn: ({ signal }) => sources.nodes.list(signal),
    enabled: commandOpen && canNodes,
    staleTime: 30_000,
    retry: false,
  });
  const certsQuery = useQuery<readonly SiteCert[]>({
    queryKey: queryKeys.host.certs.list(nodeId),
    queryFn: ({ signal }) => sources.certs.list(signal),
    enabled: commandOpen && canCerts,
    staleTime: 30_000,
    retry: false,
  });
  const sitesQuery = useQuery<readonly GatewaySite[]>({
    queryKey: queryKeys.host.sites.list(nodeId),
    queryFn: ({ signal }) => sources.gateway.sites(signal),
    enabled: commandOpen && canSites,
    staleTime: 30_000,
    retry: false,
  });

  const servicesData = servicesQuery.data;
  const nodesData = nodesQuery.data;
  const certsData = certsQuery.data;
  const sitesData = sitesQuery.data;

  const commands = useMemo<Command[]>(() => {
    void accessState;
    const navDenial = (op: OpName | null) => {
      if (op === null) return undefined;
      const a = access.availability({ op });
      return a.state === "unavailable" ? describeCause(a.cause, i18n) : undefined;
    };

    const pinnedPaths = new Set(pinned.map((p) => p.path));
    const currentIsPinned = currentEntry ? pinnedPaths.has(currentEntry.path) : false;

    const pinnedCommands: Command[] = pinned.map((entry) => ({
      id: `pin:${entry.path}`,
      label: entry.label,
      subtitle: entry.path,
      group: t("command.group.pinned"),
      keywords: ["pin", "pinned", "固定", entry.label, entry.path],
      run: () => void navigatePath(entry.path),
    }));

    const recentCommands: Command[] = recent
      .filter((entry) => !pinnedPaths.has(entry.path))
      .map((entry) => ({
        id: `recent:${entry.path}`,
        label: entry.label,
        subtitle: entry.path,
        group: t("command.group.recent"),
        keywords: ["recent", "最近", entry.label, entry.path],
        run: () => void navigatePath(entry.path),
      }));

    const scopeGroup = t("command.group.scope");
    const scopeCommands: Command[] = [
      ...(scope.kind !== "global"
        ? [
            {
              id: "scope:all-hosts",
              label: t("shell.host.allHosts"),
              subtitle: "/overview",
              group: scopeGroup,
              keywords: ["home", "hosts", "global", "全部主机", "首页", "返回"],
              run: () => void navigate({ to: "/overview" }),
            },
          ]
        : []),
      ...(scope.kind !== "governance"
        ? [
            {
              id: "scope:governance",
              label: t("nav.global.governance"),
              subtitle: "/governance/enroll",
              group: scopeGroup,
              keywords: ["governance", "admin", "settings", "平台治理", "治理"],
              run: () => void navigate({ to: "/governance/enroll" }),
            },
          ]
        : []),
    ];

    const resourceGroup = t("command.group.resources");
    const resourceCommands: Command[] = [
      ...(nodesData ?? []).map<Command>((n) => ({
        id: `res:host:${n.id}`,
        label: n.name || n.id,
        subtitle: n.name && n.name !== n.id ? n.id : undefined,
        badge: `${t("command.resource.host")} · ${n.status}`,
        group: resourceGroup,
        keywords: [
          "host",
          "machine",
          "主机",
          ...(n.id === LOCAL_HOST_ID || n.labels?.role === "hub" ? ["local", "本机"] : []),
          n.name,
          n.id,
          n.status,
          ...Object.values(n.labels ?? {}),
        ],
        run: () =>
          scope.kind === "host"
            ? void navigatePath(switchHostPath(pathname, n.id))
            : void navigate({ to: "/hosts/$hostId", params: { hostId: n.id } }),
      })),
      ...(servicesData ?? []).map<Command>((s) => ({
        id: `res:service:${s.name}`,
        label: s.name,
        subtitle: [s.runtime, s.docker?.image].filter(Boolean).join(" · ") || undefined,
        badge: `${t("command.resource.service")} · ${s.phase}`,
        group: resourceGroup,
        keywords: ["service", "服务", s.name, s.runtime, s.phase, s.docker?.image ?? ""],
        run: () => void navigate({ to: "/hosts/$hostId/services/$name", params: { hostId: activeHostId, name: s.name } }),
      })),
      ...(certsData ?? []).map<Command>((c) => ({
        id: `res:cert:${c.name}`,
        label: c.name,
        subtitle: c.domains.join(", ") || c.issuer || undefined,
        badge: t("command.resource.cert"),
        group: resourceGroup,
        keywords: ["cert", "certificate", "证书", c.name, c.issuer, c.source, ...c.domains],
        run: () =>
          void navigate({ to: "/hosts/$hostId/certificates/$name", params: { hostId: activeHostId, name: c.name } }),
      })),
      ...(sitesData ?? []).map<Command>((g) => ({
        id: `res:site:${g.name}`,
        label: g.name,
        subtitle: g.hosts.join(", ") || undefined,
        badge: t("command.resource.site"),
        group: resourceGroup,
        keywords: ["site", "gateway", "站点", "网关", g.name, g.cert, ...g.hosts],
        run: () => void navigate({ to: "/hosts/$hostId/sites/$name", params: { hostId: activeHostId, name: g.name } }),
      })),
    ];

    const navCommands: Command[] = [
      ...MODULES.map((m) => ({
        id: `go-${m.id}`,
        label: t(m.titleKey),
        subtitle: m.path.replace("$hostId", activeHostId),
        group: t("command.group.navigate"),
        keywords: [m.id, m.path],
        run: () =>
          void navigate({
            to: m.path,
            params: m.path.includes("$hostId") ? { hostId: activeHostId } : undefined,
          }),
        disabledReason: navDenial(m.requires),
      })),
      {
        id: "go-alerts",
        label: t("nav.host.alerts"),
        subtitle: `/hosts/${activeHostId}/alerts`,
        group: t("command.group.navigate"),
        keywords: ["alerts", "monitoring", "服务告警", "告警"],
        run: () => void navigate({ to: "/hosts/$hostId/alerts", params: { hostId: activeHostId } }),
        disabledReason: navDenial("service.monitor.alerts"),
      },
      {
        id: "go-identity-tokens",
        label: t("nav.gov.identityTokens"),
        subtitle: "/governance/identity/tokens",
        group: t("command.group.navigate"),
        keywords: ["tokens", "api", "API 令牌", "令牌"],
        run: () => void navigate({ to: "/governance/identity/tokens" }),
        disabledReason: navDenial("identity.token.list"),
      },
      {
        id: "go-identity-credentials",
        label: t("nav.gov.identityCredentials"),
        subtitle: "/governance/identity/credentials",
        group: t("command.group.navigate"),
        keywords: ["credentials", "cli", "凭据与集成", "凭据"],
        run: () => void navigate({ to: "/governance/identity/credentials" }),
        disabledReason: navDenial("cert.remote_cli.list"),
      },
      {
        id: "go-sso-oidc",
        label: t("nav.gov.ssoOidc"),
        subtitle: "/governance/sso/oidc",
        group: t("command.group.navigate"),
        keywords: ["oidc", "sso", "OIDC 应用", "应用"],
        run: () => void navigate({ to: "/governance/sso/oidc" }),
        disabledReason: navDenial("sso.oidc.client.list"),
      },
      {
        id: "go-sso-tickets",
        label: t("nav.gov.ssoTickets"),
        subtitle: "/governance/sso/tickets",
        group: t("command.group.navigate"),
        keywords: ["tickets", "keys", "sso", "票据密钥", "密钥"],
        run: () => void navigate({ to: "/governance/sso/tickets" }),
        disabledReason: navDenial("sso.account.list"),
      },
      {
        id: "go-docker",
        label: t("nav.host.docker"),
        subtitle: `/hosts/${activeHostId}/runtimes/docker`,
        group: t("command.group.navigate"),
        keywords: ["docker", "runtime", "container", "容器", "运行时"],
        run: () => void navigate({ to: "/hosts/$hostId/runtimes/docker", params: { hostId: activeHostId } }),
        disabledReason: navDenial("runtime.list"),
      },
      {
        id: "go-sync",
        label: t("nav.host.sync"),
        subtitle: `/hosts/${activeHostId}/sync`,
        group: t("command.group.navigate"),
        keywords: ["sync", "cross-host", "跨机同步", "同步"],
        run: () => void navigate({ to: "/hosts/$hostId/sync", params: { hostId: activeHostId } }),
        disabledReason: navDenial("node.sync.list"),
      },
      {
        id: "go-restore",
        label: t("nav.host.restore"),
        subtitle: `/hosts/${activeHostId}/restore`,
        group: t("command.group.navigate"),
        keywords: ["restore", "backup", "恢复任务", "恢复"],
        run: () => void navigate({ to: "/hosts/$hostId/restore", params: { hostId: activeHostId } }),
        disabledReason: navDenial("node.restore.list"),
      },
    ];

    const actionGroup = t("command.group.actions");
    const themeCommands: Command[] = THEMES.map((name: ThemeName) => {
      const themeLabel = tKey(t, "shell.theme.", name);
      return {
        id: `theme-${name}`,
        label: t("command.action.themeTo", { theme: themeLabel }),
        badge: name === theme ? t("command.action.current") : undefined,
        group: actionGroup,
        keywords: ["theme", "主题", name, themeLabel],
        run: () => setTheme(name),
      };
    });

    const actionCommands: Command[] = [
      ...(currentEntry
        ? [
            {
              id: "pin-current",
              label: t(currentIsPinned ? "command.action.unpinCurrent" : "command.action.pinCurrent"),
              subtitle: currentEntry.label,
              group: actionGroup,
              keywords: ["pin", "favorite", "bookmark", "固定", "收藏"],
              run: () => togglePin(currentEntry),
            },
          ]
        : []),
      {
        id: "refresh-all",
        label: t("command.action.refresh"),
        group: actionGroup,
        keywords: ["refresh", "reload", "刷新", "同步"],
        run: () => void qc.invalidateQueries(),
      },
      {
        id: "new-service",
        label: t("command.action.newService"),
        group: actionGroup,
        keywords: ["create", "new", "service", "新建", "服务"],
        run: () => void navigate({ to: "/hosts/$hostId/services/new", params: { hostId: activeHostId } }),
        disabledReason: navDenial("service.create"),
      },
      {
        id: "new-site",
        label: t("command.action.newSite"),
        group: actionGroup,
        keywords: ["create", "new", "site", "gateway", "新建", "站点"],
        run: () => void navigate({ to: "/hosts/$hostId/sites", params: { hostId: activeHostId } }),
        disabledReason: navDenial("gateway.site.set"),
      },
      {
        id: "request-cert",
        label: t("command.action.requestCert"),
        group: actionGroup,
        keywords: ["cert", "acme", "tls", "申请", "证书"],
        run: () => void navigate({ to: "/hosts/$hostId/certificates", params: { hostId: activeHostId } }),
        disabledReason: navDenial("cert.acme"),
      },
      ...(scope.kind !== "global"
        ? [
            {
              id: "toggle-sidebar",
              label: t("command.action.toggleSidebar"),
              group: actionGroup,
              keywords: ["sidebar", "nav", "侧栏", "折叠", "展开"],
              run: () => setSidebarCollapsed(!sidebarCollapsed),
            },
          ]
        : []),
      {
        id: "inspector",
        label: t("command.toggleInspector"),
        group: actionGroup,
        keywords: ["inspector", "panel", "详情"],
        run: () => setInspectorOpen(!inspectorOpen),
      },
      {
        id: "soundscape",
        label: t("command.action.toggleSoundscape"),
        badge: t(soundEnabled ? "command.action.soundOn" : "command.action.soundOff"),
        group: actionGroup,
        keywords: ["sound", "audio", "mute", "声景", "音效", "静音"],
        run: () => setSoundscapeEnabled(!soundEnabled),
      },
      {
        id: "perf-hud",
        label: t("command.action.togglePerfHud"),
        badge: t(perfHudEnabled ? "settings.on" : "settings.off"),
        group: actionGroup,
        keywords: ["perf", "performance", "fps", "hud", "vitals", "性能", "帧率", "监控", "诊断"],
        run: () => updatePerfPrefs({ hudEnabled: !perfHudEnabled }),
      },
      ...themeCommands,
      {
        id: "locale",
        label: t("command.toggleLanguage"),
        group: actionGroup,
        keywords: ["language", "lang", "语言"],
        run: () => setLocale(locale === "zh-CN" ? "en" : "zh-CN"),
      },
    ];

    return [...scopeCommands, ...pinnedCommands, ...recentCommands, ...resourceCommands, ...navCommands, ...actionCommands];
  }, [
    access,
    accessState,
    activeHostId,
    certsData,
    currentEntry,
    i18n,
    inspectorOpen,
    locale,
    navigate,
    navigatePath,
    nodesData,
    pathname,
    perfHudEnabled,
    pinned,
    qc,
    recent,
    scope.kind,
    servicesData,
    setInspectorOpen,
    setLocale,
    setSidebarCollapsed,
    setSoundscapeEnabled,
    setTheme,
    sidebarCollapsed,
    sitesData,
    soundEnabled,
    t,
    theme,
  ]);

  // 壳命令作为总线的基础贡献者；业务页面可各自声明式登记上下文命令
  useRegisterCommands("shell", commands);
  return null;
}
