import { render } from "@testing-library/react";
import type { ComponentProps, ReactElement } from "react";
import { QueryClient } from "@tanstack/react-query";
import { AppProviders } from "../app/AppProviders";
import { AuthenticatedProviders } from "../app/AuthenticatedProviders";
import { createTestAppElement, createTestRouterElement } from "../routing/testing";
import type { SettingSource } from "../settings";
import { createAccessStore, type FactSource } from "../access";
import type { TemplateSource } from "../modules/identity/template";
import type { NotificationSource } from "../modules/notifications/source";
import { createTestFactSource, verdict } from "../access/testing";
import { createTestSettingSource } from "../settings/testing";
import { createTestNotificationSource } from "../modules/notifications/testing";
import { createTestAlertDeliverySource } from "../modules/alert-delivery/testing";
import type { AlertDeliverySource } from "../modules/alert-delivery/source";
import { createTestBackupsSource } from "../modules/backups/testing";
import type { BackupsSource } from "../modules/backups/source";
import type { SessionSource } from "../session";
import { createTestSessionSource } from "../session/testing";
import type { AuditSource } from "../modules/audit/source";
import { createTestAuditSource } from "../modules/audit/testing";
import type { CertSource } from "../modules/certificates/source";
import { createTestCertSource } from "../modules/certificates/testing";
import type { IdentitySource } from "../modules/identity/source";
import { createTestIdentitySource } from "../modules/identity/testing";
import type { HostUsersSource } from "../modules/host-users/source";
import type { SshKeysSource } from "../modules/host-users/ssh-keys-source";
import type { SshdSource } from "../modules/host-users/sshd-source";
import { createTestHostUsersSource, createTestSshdSource, createTestSshKeysSource } from "../modules/host-users/testing";
import type { HostGroupsSource } from "../modules/host-groups/source";
import { createTestHostGroupsSource } from "../modules/host-groups/testing";
import type { DiscoverySource } from "../modules/discovery/source";
import { createTestDiscoverySource } from "../modules/discovery/testing";
import type { ServiceAlertsSource } from "../modules/service-alerts/source";
import { createTestServiceAlertsSource } from "../modules/service-alerts/testing";
import type { SystemSource } from "../modules/system/source";
import { createTestSystemSource } from "../modules/system/testing";
import type { GatewaySource } from "../modules/sites/source";
import { createTestGatewaySource } from "../modules/sites/testing";
import type { ServicesSource } from "../modules/services/source";
import type { RuntimesSource } from "../modules/runtimes/source";
import { createTestRuntimesSource } from "../modules/runtimes/testing";
import type { FleetSource } from "../modules/fleet/source";
import { createTestFleetSource } from "../modules/fleet/testing";
import type { SyncRestoreSource } from "../modules/sync-restore/source";
import { createTestSyncRestoreSource } from "../modules/sync-restore/testing";
import { createAppClient, type AppClient } from "../api";
import { createTelemetryStream, type ContractGuard, type EventStream, type SessionChannel, type TelemetryStream } from "../control";
import { createFakeTransport } from "./fake-transport";
import { createNodeScopeStore, type NodeScopeStore } from "../node-scope";
import { createTestContractGuard } from "../control/testing";
import { createTestEventStream } from "../events/testing";
import { createTestServicesSource } from "../modules/services/testing";
import { MODULES } from "../modules/registry";

export interface TestSources {
  settingSource?: SettingSource;
  accessSource?: FactSource;
  templateSource?: TemplateSource;
  notificationSource?: NotificationSource;
  alertDeliverySource?: AlertDeliverySource;
  backupsSource?: BackupsSource;
  sessionSource?: SessionSource;
  auditSource?: AuditSource;
  certSource?: CertSource;
  identitySource?: IdentitySource;
  hostUsersSource?: HostUsersSource;
  sshKeysSource?: SshKeysSource;
  sshdSource?: SshdSource;
  hostGroupsSource?: HostGroupsSource;
  discoverySource?: DiscoverySource;
  serviceAlertsSource?: ServiceAlertsSource;
  systemSource?: SystemSource;
  gatewaySource?: GatewaySource;
  servicesSource?: ServicesSource;
  runtimesSource?: RuntimesSource;
  fleetSource?: FleetSource;
  syncRestoreSource?: SyncRestoreSource;
  contractGuard?: ContractGuard;
  eventStream?: EventStream;
  telemetryStream?: TelemetryStream;
  nodeScope?: NodeScopeStore;
  client?: AppClient;
  theme?: ComponentProps<typeof AppProviders>["theme"];
  locale?: ComponentProps<typeof AppProviders>["locale"];
}

/** 组件测试统一入口：与线上相同的 Provider 组合，数据源全部是测试替身；固定中文与深色；路由用内存 history。 */
export async function renderWithProviders(ui: ReactElement, { route = "/", ...sources }: { route?: string } & TestSources = {}) {
  return renderRouted(await createTestRouterElement(<AuthenticatedProviders>{ui}</AuthenticatedProviders>, route), sources);
}

/** 页面级集成测试：整棵真实路由树停在 route（外框、搜索参数、子路由都和线上一样），数据源同样是替身。 */
export async function renderRoute(route: string, sources: TestSources = {}) {
  return renderRouted(await createTestAppElement(route), sources);
}

function renderRouted(routed: ReactElement, sources: TestSources) {
  const telemetry = sources.telemetryStream ?? createTelemetryStream({ factory: () => ({ readyState: 1, onopen: null, onmessage: null, onerror: null, close: () => {} }) });
  const nodeScope = sources.nodeScope ?? createNodeScopeStore(memoryStorage());
  const noopTransport = createFakeTransport(() => ({}), { authzRevision: 0 });
  const noopChannel: SessionChannel = {
    open: () => ({ input: () => undefined, close: () => undefined }),
  };
  const client = sources.client ?? createAppClient(noopTransport, noopChannel, telemetry);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  const access = createAccessStore(sources.accessSource ?? allowModules());
  return Object.assign(
    render(
    <AppProviders
      theme={sources.theme ?? "dark"}
      locale={sources.locale ?? "zh-CN"}
      storage={memoryStorage()}
      queryClient={queryClient}
      sources={{
        client,
        nodeScope,
        telemetry,
        access,
        settings: sources.settingSource ?? createTestSettingSource(),
        template: sources.templateSource ?? NO_TEMPLATE_UPDATE,
        notifications: sources.notificationSource ?? createTestNotificationSource(),
        alertDelivery: sources.alertDeliverySource ?? createTestAlertDeliverySource(),
        backups: sources.backupsSource ?? createTestBackupsSource(),
        session: sources.sessionSource ?? createTestSessionSource(),
        audit: sources.auditSource ?? createTestAuditSource(),
        certs: sources.certSource ?? createTestCertSource(),
        identity: sources.identitySource ?? createTestIdentitySource(),
        discovery: sources.discoverySource ?? createTestDiscoverySource(),
    serviceAlerts: sources.serviceAlertsSource ?? createTestServiceAlertsSource(),
        system: sources.systemSource ?? createTestSystemSource(),
        gateway: sources.gatewaySource ?? createTestGatewaySource(),
        services: sources.servicesSource ?? createTestServicesSource(),
        runtimes: sources.runtimesSource ?? createTestRuntimesSource(),
        fleet: sources.fleetSource ?? createTestFleetSource(),
    syncRestore: sources.syncRestoreSource ?? createTestSyncRestoreSource(),
        hostUsers: sources.hostUsersSource ?? createTestHostUsersSource(),
        sshKeys: sources.sshKeysSource ?? createTestSshKeysSource(),
        sshd: sources.sshdSource ?? createTestSshdSource(),
        hostGroups: sources.hostGroupsSource ?? createTestHostGroupsSource(),
        contract: sources.contractGuard ?? createTestContractGuard(),
        events: sources.eventStream ?? createTestEventStream(),
      }}
    >
      {routed}
    </AppProviders>,
    ),
    { queryClient, access, nodeScope, telemetry },
  );
}

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), clear: () => m.clear(), key: () => null, get length() { return m.size; } };
}

/** 默认权限替身：所有模块及子页的读 op 都允许 */
function allowModules() {
  const ops = Object.fromEntries(MODULES.flatMap((m) => (m.requires ? [[m.requires, verdict(true)]] : [])));
  ops["audit.exec.list"] = verdict(true);
  ops["cert.remote_cli.list"] = verdict(true);
  ops["identity.token.list"] = verdict(true);
  ops["sso.oidc.client.list"] = verdict(true);
  ops["service.monitor.alerts"] = verdict(true);
  ops["node.sync.list"] = verdict(true);
  ops["node.restore.list"] = verdict(true);
  return createTestFactSource({ ops });
}

/** 默认升级提示替身：没有待处理版本 */
const NO_TEMPLATE_UPDATE: TemplateSource = { show: async () => null, dismiss: async () => undefined };
