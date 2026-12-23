import { createContractGuard, createControlEventStream, createControlSessionChannel, createControlTransport, createTelemetryStream, type ContractGuard, type EventStream, type TelemetryStream } from "../control";
import { createAppClient, type AppClient } from "../api";
import { lazyAsyncSource, lazyServicesSource } from "./lazy-source";
import { createNodeScopeStore, type NodeScopeStore } from "../node-scope";
import { createAccessStore, createControlFactSource, type AccessStore } from "../access";
import { createControlSettingSource, currentUiLocale, type SettingSource } from "../settings";
import type { TemplateSource } from "../modules/identity/template";
import type { AuditSource } from "../modules/audit/source";
import type { CertSource } from "../modules/certificates/source";
import type { IdentitySource } from "../modules/identity/source";
import type { MonitorSource } from "../modules/monitoring/source";
import type { SystemSource } from "../modules/system/source";
import type { GatewaySource } from "../modules/sites/source";
import { createControlSessionSource, type SessionSource } from "../session";
import type { NotificationSource } from "../modules/notifications/source";
import type { AlertDeliverySource } from "../modules/alert-delivery/source";
import type { BackupsSource } from "../modules/backups/source";
import type { ServicesSource } from "../modules/services/source";
import type { RuntimesSource } from "../modules/runtimes/source";
import type { NodesSource } from "../modules/nodes/source";
import type { HostUsersSource } from "../modules/host-users/source";
import type { SshKeysSource } from "../modules/host-users/ssh-keys-source";
import type { SshdSource } from "../modules/host-users/sshd-source";
import type { HostGroupsSource } from "../modules/host-groups/source";

/** 应用的全部数据源：只有这一处创建，全部经同一个控制服务传输层。 */
export interface AppSources {
  /** 统一类型安全客户端 */
  client: AppClient;
  /** 全局目标节点作用域（X-AirCreach-Node） */
  nodeScope: NodeScopeStore;
  /** 宿主机实时遥测流（GET /api/nodes/telemetry/stream） */
  telemetry: TelemetryStream;
  /** 前后端契约指纹的核对（应用最外层的契约门用） */
  contract: ContractGuard;
  /** 运行时事件推送（GET /api/events），整个应用一条流 */
  events: EventStream;
  access: AccessStore;
  settings: SettingSource;
  template: TemplateSource;
  notifications: NotificationSource;
  alertDelivery: AlertDeliverySource;
  backups: BackupsSource;
  session: SessionSource;
  audit: AuditSource;
  certs: CertSource;
  identity: IdentitySource;
  monitor: MonitorSource;
  system: SystemSource;
  gateway: GatewaySource;
  services: ServicesSource;
  runtimes: RuntimesSource;
  nodes: NodesSource;
  hostUsers: HostUsersSource;
  sshKeys: SshKeysSource;
  sshd: SshdSource;
  hostGroups: HostGroupsSource;
}

export function createControlSources(): AppSources {
  // 确认头的档位来自权限快照；传输层先建，权限仓库建好后经闭包取到
  const ref: { access?: AccessStore } = {};
  const transport = createControlTransport({ confirmTier: (op) => ref.access?.confirmTier(op) ?? "none" });
  const access = createAccessStore(createControlFactSource(transport));
  ref.access = access;
  const whoami = () => transport.call("identity.whoami");
  const sessionChannel = createControlSessionChannel({ confirmTier: (op) => access.confirmTier(op), probe: whoami });
  const telemetry = createTelemetryStream({ probe: whoami });
  const nodeScope = createNodeScopeStore();
  const client = createAppClient(transport, sessionChannel, telemetry);

  // 宿主机域专属代理：自动将当前全局选中的远端节点 ID 注入 X-AirCreach-Node 与 WS 首帧 node_id
  const hostTransport: typeof transport = {
    ...transport,
    call(op, params, options) {
      const target = nodeScope.get().nodeId ?? undefined;
      return transport.call(op, params, { ...options, nodeId: options?.nodeId ?? target });
    },
  };
  const hostSessionChannel: typeof sessionChannel = {
    open(op, params, handlers, options) {
      const target = nodeScope.get().nodeId ?? undefined;
      return sessionChannel.open(op, params, handlers, { ...options, nodeId: options?.nodeId ?? target });
    },
  };

  return {
    client,
    nodeScope,
    telemetry,
    contract: createContractGuard(transport),
    events: createControlEventStream({ probe: whoami, node: () => nodeScope.get().nodeId ?? undefined }),
    access,
    settings: createControlSettingSource(transport, currentUiLocale),
    template: lazyAsyncSource(async () => (await import("../modules/identity/template")).createControlTemplateSource(transport)),
    notifications: lazyAsyncSource(async () => (await import("../modules/notifications/source")).createControlNotificationSource(transport)),
    alertDelivery: lazyAsyncSource(async () => (await import("../modules/alert-delivery/source")).createControlAlertDeliverySource(transport)),
    backups: lazyAsyncSource(async () => (await import("../modules/backups/source")).createControlBackupsSource(transport)),
    session: createControlSessionSource(transport),
    audit: lazyAsyncSource(async () => (await import("../modules/audit/source")).createControlAuditSource(transport, hostTransport)),
    certs: lazyAsyncSource(async () => (await import("../modules/certificates/source")).createControlCertSource(hostTransport, transport)),
    identity: lazyAsyncSource(async () => (await import("../modules/identity/source")).createControlIdentitySource(transport)),
    monitor: lazyAsyncSource(async () => (await import("../modules/monitoring/source")).createControlMonitorSource(hostTransport)),
    system: lazyAsyncSource(async () => (await import("../modules/system/source")).createControlSystemSource(hostTransport)),
    gateway: lazyAsyncSource(async () => (await import("../modules/sites/source")).createControlGatewaySource(hostTransport)),
    services: lazyServicesSource(async () => (await import("../modules/services/source")).createControlServicesSource(hostTransport, hostSessionChannel, () => nodeScope.get().nodeId)),
    runtimes: lazyAsyncSource(async () => (await import("../modules/runtimes/source")).createControlRuntimesSource(hostTransport)),
    nodes: lazyAsyncSource(async () => (await import("../modules/nodes/source")).createControlNodesSource(transport)),
    hostUsers: lazyAsyncSource(async () => (await import("../modules/host-users/source")).createControlHostUsersSource(hostTransport)),
    sshKeys: lazyAsyncSource(async () => (await import("../modules/host-users/ssh-keys-source")).createControlSshKeysSource(hostTransport)),
    sshd: lazyAsyncSource(async () => (await import("../modules/host-users/sshd-source")).createControlSshdSource(hostTransport)),
    hostGroups: lazyAsyncSource(async () => (await import("../modules/host-groups/source")).createControlHostGroupsSource(hostTransport)),
  };
}
