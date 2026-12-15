import { createContractGuard, createCtlEventStream, createCtlTransport, type ContractGuard, type EventStream } from "../ctl";
import { createAccessStore, createCtlFactSource, type AccessStore } from "../access";
import { createCtlSettingSource, type SettingSource } from "../settings";
import { createCtlFactorySource, type FactorySource } from "../modules/identity/factory";
import { createCtlPluginSource } from "../modules/plugins/ctl-source";
import type { PluginSource } from "../modules/plugins/source";
import { createCtlAuditSource, type AuditSource } from "../modules/audit/source";
import { createCtlCertSource, type CertSource } from "../modules/certificates/source";
import { createCtlIdentitySource, type IdentitySource } from "../modules/identity/source";
import { createCtlMonitorSource, type MonitorSource } from "../modules/monitoring/source";
import { createCtlSystemSource, type SystemSource } from "../modules/system/source";
import { createCtlOverviewSource, type OverviewSource } from "../modules/overview/source";
import { createCtlGatewaySource, type GatewaySource } from "../modules/sites/source";
import { createCtlSessionSource, type SessionSource } from "../session";
import { createCtlNotificationSource, type NotificationSource } from "../modules/notifications/source";
import { createCtlServicesSource, type ServicesSource } from "../modules/services/source";

/** 应用的全部数据源：只有这一处创建，全部经同一个 CTL 传输层。 */
export interface AppSources {
  /** 前后端契约指纹的核对（应用最外层的契约门用） */
  contract: ContractGuard;
  /** 运行时事件推送（GET /api/events），整个应用一条流 */
  events: EventStream;
  access: AccessStore;
  settings: SettingSource;
  factory: FactorySource;
  plugins: PluginSource;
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
}

export function createCtlSources(): AppSources {
  // 确认头的档位来自权限快照；传输层先建，权限仓库建好后经闭包取到
  const ref: { access?: AccessStore } = {};
  const transport = createCtlTransport({ confirmTier: (op) => ref.access?.confirmTier(op) ?? "none" });
  const access = createAccessStore(createCtlFactSource(transport));
  ref.access = access;
  return {
    contract: createContractGuard(transport),
    events: createCtlEventStream({ probe: () => transport.call("identity.whoami") }),
    access,
    settings: createCtlSettingSource(transport),
    factory: createCtlFactorySource(transport),
    plugins: createCtlPluginSource(transport),
    notifications: createCtlNotificationSource(transport),
    session: createCtlSessionSource(transport),
    audit: createCtlAuditSource(transport),
    certs: createCtlCertSource(transport),
    identity: createCtlIdentitySource(transport),
    monitor: createCtlMonitorSource(transport),
    system: createCtlSystemSource(transport),
    overview: createCtlOverviewSource(transport),
    gateway: createCtlGatewaySource(transport),
    services: createCtlServicesSource(transport),
  };
}
