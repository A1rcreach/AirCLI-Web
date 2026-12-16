import { createContractGuard, createControlEventStream, createControlSessionChannel, createControlTransport, type ContractGuard, type EventStream } from "../control";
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
  return {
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
    monitor: createControlMonitorSource(transport),
    system: createControlSystemSource(transport),
    overview: createControlOverviewSource(transport),
    gateway: createControlGatewaySource(transport),
    services: createControlServicesSource(transport, createControlSessionChannel({ confirmTier: (op) => access.confirmTier(op), probe: whoami })),
    runtimes: createControlRuntimesSource(transport),
    nodes: createControlNodesSource(transport),
  };
}
