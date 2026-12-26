import type { AppSources } from "../ports";
import { bindTransportNode, createContractGuard, createControlEventStream, createControlSessionChannel, createControlTransport, createTelemetryStream } from "../control";
import { createAppClient } from "../api";
import { lazyAsyncSource, lazyHostSource, lazyServicesSource } from "./lazy-source";
import { createNodeScopeStore } from "../node-scope";
import { createAccessStore, createControlFactSource, type AccessStore } from "../access";
import { createControlSettingSource } from "../settings";
import { currentUiLocale } from "../i18n/current-locale";
import { renderBackendText } from "../i18n/backend-text";
import { createControlSessionSource } from "../session";

export type { AppSources } from "../ports";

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

  // 宿主机域请求级节点绑定：为指定 nodeId 构造固定传输层与会话通道，绝不在异步等待后回读可变全局 nodeScope
  const currentNodeId = () => nodeScope.get().nodeId;
  const hostTransportFor = (pinnedNodeId: string | null) => bindTransportNode(transport, pinnedNodeId);
  const hostSessionChannelFor = (pinnedNodeId: string | null): typeof sessionChannel => {
    const target = pinnedNodeId ?? undefined;
    return {
      open(op, params, handlers, options) {
        return sessionChannel.open(op, params, handlers, { ...options, nodeId: options?.nodeId ?? target });
      },
    };
  };

  return {
    client,
    nodeScope,
    telemetry,
    contract: createContractGuard(transport),
    events: createControlEventStream({ probe: whoami, node: () => nodeScope.get().nodeId ?? undefined }),
    access,
    settings: createControlSettingSource(transport, (e) => (e.text ? renderBackendText(currentUiLocale(), e.text) : e.message)),
    template: lazyAsyncSource(async () => (await import("../modules/identity/template")).createControlTemplateSource(transport)),
    notifications: lazyAsyncSource(async () => (await import("../modules/notifications/source")).createControlNotificationSource(transport)),
    alertDelivery: lazyAsyncSource(async () => (await import("../modules/alert-delivery/source")).createControlAlertDeliverySource(transport)),
    backups: lazyAsyncSource(async () => (await import("../modules/backups/source")).createControlBackupsSource(transport)),
    session: createControlSessionSource(transport),
    audit: lazyHostSource(currentNodeId, async () => {
      const { createControlAuditSource } = await import("../modules/audit/source");
      return (nodeId) => createControlAuditSource(transport, hostTransportFor(nodeId));
    }),
    certs: lazyHostSource(currentNodeId, async () => {
      const { createControlCertSource } = await import("../modules/certificates/source");
      return (nodeId) => createControlCertSource(hostTransportFor(nodeId), transport);
    }),
    identity: lazyAsyncSource(async () => (await import("../modules/identity/source")).createControlIdentitySource(transport)),
    discovery: lazyHostSource(currentNodeId, async () => {
      const { createControlDiscoverySource } = await import("../modules/discovery/source");
      return (nodeId) => createControlDiscoverySource(hostTransportFor(nodeId));
    }),
    serviceAlerts: lazyHostSource(currentNodeId, async () => {
      const { createControlServiceAlertsSource } = await import("../modules/service-alerts/source");
      return (nodeId) => createControlServiceAlertsSource(hostTransportFor(nodeId));
    }),
    system: lazyHostSource(currentNodeId, async () => {
      const { createControlSystemSource } = await import("../modules/system/source");
      return (nodeId) => createControlSystemSource(hostTransportFor(nodeId));
    }),
    gateway: lazyHostSource(currentNodeId, async () => {
      const { createControlGatewaySource } = await import("../modules/sites/source");
      return (nodeId) => createControlGatewaySource(hostTransportFor(nodeId));
    }),
    services: lazyServicesSource(currentNodeId, async () => {
      const { createControlServicesSource } = await import("../modules/services/source");
      return (nodeId) => createControlServicesSource(hostTransportFor(nodeId), hostSessionChannelFor(nodeId), () => nodeId);
    }),
    runtimes: lazyHostSource(currentNodeId, async () => {
      const { createControlRuntimesSource } = await import("../modules/runtimes/source");
      return (nodeId) => createControlRuntimesSource(hostTransportFor(nodeId));
    }),
    fleet: lazyAsyncSource(async () => (await import("../modules/fleet/source")).createControlFleetSource(transport)),
    syncRestore: lazyAsyncSource(async () => (await import("../modules/sync-restore/source")).createControlSyncRestoreSource(transport)),
    hostUsers: lazyHostSource(currentNodeId, async () => {
      const { createControlHostUsersSource } = await import("../modules/host-users/source");
      return (nodeId) => createControlHostUsersSource(hostTransportFor(nodeId));
    }),
    sshKeys: lazyHostSource(currentNodeId, async () => {
      const { createControlSshKeysSource } = await import("../modules/host-users/ssh-keys-source");
      return (nodeId) => createControlSshKeysSource(hostTransportFor(nodeId));
    }),
    sshd: lazyHostSource(currentNodeId, async () => {
      const { createControlSshdSource } = await import("../modules/host-users/sshd-source");
      return (nodeId) => createControlSshdSource(hostTransportFor(nodeId));
    }),
    hostGroups: lazyHostSource(currentNodeId, async () => {
      const { createControlHostGroupsSource } = await import("../modules/host-groups/source");
      return (nodeId) => createControlHostGroupsSource(hostTransportFor(nodeId));
    }),
  };
}
