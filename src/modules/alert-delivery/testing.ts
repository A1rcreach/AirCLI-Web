import type {
  NotifyChannelInfo,
  NotifyDeliveryGetResult,
  NotifyDeliveryInfo,
  NotifyInhibitInfo,
  NotifyPipelineStatusResult,
  NotifyRouteInfo,
  NotifyRoutePreviewResult,
  NotifySilenceInfo,
} from "../../contract/contract";
import type { AlertDeliverySource } from "./source";

export interface TestAlertDeliveryData {
  pipelineStatus?: NotifyPipelineStatusResult;
  deliveries?: NotifyDeliveryInfo[];
  nextCursor?: string;
  deliveryDetail?: Record<string, NotifyDeliveryGetResult>;
  channels?: NotifyChannelInfo[];
  routes?: NotifyRouteInfo[];
  silences?: NotifySilenceInfo[];
  inhibits?: NotifyInhibitInfo[];
  previewResult?: NotifyRoutePreviewResult;
}

export function createTestAlertDeliverySource(data: TestAlertDeliveryData = {}): AlertDeliverySource {
  const channels = [...(data.channels ?? [])];
  const routes = [...(data.routes ?? [])];
  const silences = [...(data.silences ?? [])];
  const inhibits = [...(data.inhibits ?? [])];
  const deliveries = [...(data.deliveries ?? [])];

  return {
    async pipelineStatus() {
      return (
        data.pipelineStatus ?? {
          queue_by_state: { queued: 0, sent: 0 },
          dead_count: 0,
          active_signals: 0,
          spoke_lag_max: 0,
          spoke_overflow_nodes: 0,
          kinds: [],
        }
      );
    },
    async listDeliveries() {
      return { deliveries, ...(data.nextCursor ? { next_cursor: data.nextCursor } : {}) };
    },
    async getDelivery(id) {
      const found = data.deliveryDetail?.[id];
      if (found) return found;
      const d = deliveries.find((x) => x.id === id) ?? {
        id,
        channel_id: "ch-1",
        signal_id: "sig-1",
        group_key: "default",
        state: "dead",
        attempt: 1,
        next_attempt_at: 0,
        created_at: 1700000000,
        updated_at: 1700000000,
      };
      return { delivery: d, attempts: [] };
    },
    async replayDeliveries(ids) {
      return { outcomes: ids.map((id) => ({ id, status: "replayed" })) };
    },
    async discardDeliveries(ids) {
      return { outcomes: ids.map((id) => ({ id, status: "discarded" })) };
    },
    async listChannels() {
      return channels;
    },
    async createChannel(p) {
      const info: NotifyChannelInfo = {
        id: `ch-${channels.length + 1}`,
        name: p.name,
        kind: p.kind,
        enabled: !p.disabled,
        config: p.config,
        has_secret: Boolean(p.secret || p.signing_secret),
        created_at: 1700000000,
        updated_at: 1700000000,
      };
      channels.push(info);
      return info;
    },
    async updateChannel(p) {
      const idx = channels.findIndex((c) => c.id === p.id);
      const foundCh = channels[idx];
      const cur = foundCh ?? {
        id: p.id,
        name: p.name ?? "ch",
        kind: "webhook",
        enabled: true,
        has_secret: false,
        created_at: 1700000000,
        updated_at: 1700000000,
      };
      const next: NotifyChannelInfo = {
        ...cur,
        name: p.name ?? cur.name,
        enabled: p.state ? p.state === "enabled" : cur.enabled,
        config: p.config ?? cur.config,
        has_secret: cur.has_secret || Boolean(p.secret || p.signing_secret),
        updated_at: 1700000001,
      };
      if (idx >= 0) channels[idx] = next;
      return next;
    },
    async deleteChannel(id) {
      const idx = channels.findIndex((c) => c.id === id);
      if (idx >= 0) channels.splice(idx, 1);
    },
    async testChannel() {
      return { ok: true, status_code: 200, latency_ms: 42 };
    },
    async listRoutes() {
      return routes;
    },
    async createRoute(p) {
      const info: NotifyRouteInfo = {
        id: `rt-${routes.length + 1}`,
        name: p.name,
        priority: p.priority,
        enabled: p.enabled ?? true,
        matchers: p.matchers,
        channel_ids: p.channel_ids,
        continue_chain: p.continue_chain ?? false,
        group_by: p.group_by,
        group_wait_sec: p.group_wait_sec ?? 30,
        repeat_interval_sec: p.repeat_interval_sec ?? 3600,
        escalate_after_sec: p.escalate_after_sec,
        escalate_channel_ids: p.escalate_channel_ids,
        created_at: 1700000000,
        updated_at: 1700000000,
      };
      routes.push(info);
      return info;
    },
    async updateRoute(p) {
      const idx = routes.findIndex((r) => r.id === p.id);
      const cur = routes[idx];
      if (!cur) throw new Error(`route not found: ${p.id}`);
      const next: NotifyRouteInfo = {
        ...cur,
        ...p,
        updated_at: 1700000001,
      };
      routes[idx] = next;
      return next;
    },
    async deleteRoute(id) {
      const idx = routes.findIndex((r) => r.id === id);
      if (idx >= 0) routes.splice(idx, 1);
    },
    async previewRoute() {
      return (
        data.previewResult ?? {
          matched_route_ids: [],
          channel_ids: [],
          group_key: "",
          group_wait_sec: 0,
          repeat_interval_sec: 0,
          silenced: false,
          inhibited: false,
        }
      );
    },
    async listSilences() {
      return silences;
    },
    async createSilence(p) {
      const info: NotifySilenceInfo = {
        id: `sil-${silences.length + 1}`,
        matchers: p.matchers,
        starts_at: p.starts_at ?? 1700000000,
        ends_at: p.ends_at,
        comment: p.comment,
        created_by: "test",
        created_at: 1700000000,
        updated_at: 1700000000,
      };
      silences.push(info);
      return info;
    },
    async updateSilence(p) {
      const idx = silences.findIndex((s) => s.id === p.id);
      const cur = silences[idx];
      if (!cur) throw new Error(`silence not found: ${p.id}`);
      const next: NotifySilenceInfo = { ...cur, ...p, updated_at: 1700000001 };
      silences[idx] = next;
      return next;
    },
    async deleteSilence(id) {
      const idx = silences.findIndex((s) => s.id === id);
      if (idx >= 0) silences.splice(idx, 1);
    },
    async listInhibits() {
      return inhibits;
    },
    async createInhibit(p) {
      const info: NotifyInhibitInfo = {
        id: `inh-${inhibits.length + 1}`,
        name: p.name,
        enabled: p.enabled ?? true,
        source_matchers: p.source_matchers,
        target_matchers: p.target_matchers,
        equal_labels: p.equal_labels,
        created_at: 1700000000,
        updated_at: 1700000000,
      };
      inhibits.push(info);
      return info;
    },
    async updateInhibit(p) {
      const idx = inhibits.findIndex((r) => r.id === p.id);
      const cur = inhibits[idx];
      if (!cur) throw new Error(`inhibit not found: ${p.id}`);
      const next: NotifyInhibitInfo = { ...cur, ...p, updated_at: 1700000001 };
      inhibits[idx] = next;
      return next;
    },
    async deleteInhibit(id) {
      const idx = inhibits.findIndex((r) => r.id === id);
      if (idx >= 0) inhibits.splice(idx, 1);
    },
  };
}
