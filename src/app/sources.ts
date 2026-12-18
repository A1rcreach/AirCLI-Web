import { createContractGuard, createControlEventStream, createControlSessionChannel, createControlTransport, createTelemetryStream, type ContractGuard, type EventStream, type TelemetryStream } from "../control";
import { createAppClient, type AppClient } from "../api";
import { createNodeScopeStore, type NodeScopeStore } from "../node-scope";
import { createAccessStore, createControlFactSource, type AccessStore } from "../access";
import { createControlSettingSource, type SettingSource } from "../settings";
import { createControlTemplateSource, type TemplateSource } from "../modules/identity/template";
import { createControlAuditSource, type AuditSource } from "../modules/audit/source";
import { createControlCertSource, type CertSource } from "../modules/certificates/source";
import { createControlIdentitySource, type IdentitySource } from "../modules/identity/source";
import { createControlMonitorSource, type MonitorSource } from "../modules/monitoring/source";
import { createControlSystemSource, type SystemSource } from "../modules/system/source";
import { createControlOverviewSource, type OverviewSource } from "../modules/overview/source";
import { createControlGatewaySource, type GatewaySource } from "../modules/sites/source";
import { createControlSessionSource, type SessionSource } from "../session";
import { createControlNotificationSource, type NotificationSource } from "../modules/notifications/source";
import { createControlServicesSource, type ServicesSource } from "../modules/services/source";
import { createControlRuntimesSource, type RuntimesSource } from "../modules/runtimes/source";
import { createControlNodesSource, type NodesSource } from "../modules/nodes/source";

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
  session: SessionSource;
  audit: AuditSource;
  certs: CertSource;
  identity: IdentitySource;
  monitor: MonitorSource;
  system: SystemSource;
  overview: OverviewSource;
  gateway: GatewaySource;
  services: ServicesSource;
  runtimes: RuntimesSource;
  nodes: NodesSource;
}

export function createControlSources(): AppSources {
  // 确认头的档位来自权限快照；传输层先建，权限仓库建好后经闭包取到
  const ref: { access?: AccessStore } = {};
  const transport = createControlTransport({ confirmTier: (op) => ref.access?.confirmTier(op) ?? "none" });
  const access = createAccessStore(createControlFactSource(transport));
  ref.access = access;
  const whoami = () => transport.call("identity.whoami");
  const sessionChannel = createControlSessionChannel({ confirmTier: (op) => access.confirmTier(op), probe: whoami });
  const telemetry = createTelemetryStream();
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
    events: createControlEventStream({ probe: whoami }),
    access,
    settings: createControlSettingSource(transport),
    template: createControlTemplateSource(transport),
    notifications: createControlNotificationSource(transport),
    session: createControlSessionSource(transport),
    audit: createControlAuditSource(transport),
    certs: createControlCertSource(transport),
    identity: createControlIdentitySource(transport),
    monitor: createControlMonitorSource(hostTransport),
    system: createControlSystemSource(transport),
    overview: createControlOverviewSource(transport),
    gateway: createControlGatewaySource(transport),
    services: createControlServicesSource(hostTransport, hostSessionChannel),
    runtimes: createControlRuntimesSource(hostTransport),
    nodes: createControlNodesSource(transport),
  };
}
