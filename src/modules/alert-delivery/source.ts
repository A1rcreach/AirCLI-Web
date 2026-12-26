import type { ControlTransport } from "../../control";
import type {
  NotifyChannelCreateParams,
  NotifyChannelInfo,
  NotifyChannelTestResult,
  NotifyChannelUpdateParams,
  NotifyDeliveryBatchResult,
  NotifyDeliveryGetResult,
  NotifyDeliveryListParams,
  NotifyDeliveryListResult,
  NotifyInhibitCreateParams,
  NotifyInhibitInfo,
  NotifyInhibitUpdateParams,
  NotifyPipelineStatusResult,
  NotifyRouteCreateParams,
  NotifyRouteInfo,
  NotifyRoutePreviewParams,
  NotifyRoutePreviewResult,
  NotifyRouteUpdateParams,
  NotifySilenceCreateParams,
  NotifySilenceInfo,
  NotifySilenceUpdateParams,
} from "../../contract/contract";

export interface AlertDeliverySource {
  pipelineStatus(signal?: AbortSignal): Promise<NotifyPipelineStatusResult>;
  listDeliveries(params: NotifyDeliveryListParams, signal?: AbortSignal): Promise<NotifyDeliveryListResult>;
  getDelivery(id: string, signal?: AbortSignal): Promise<NotifyDeliveryGetResult>;
  replayDeliveries(ids: readonly string[]): Promise<NotifyDeliveryBatchResult>;
  discardDeliveries(ids: readonly string[], reason?: string): Promise<NotifyDeliveryBatchResult>;

  listChannels(signal?: AbortSignal): Promise<readonly NotifyChannelInfo[]>;
  createChannel(params: NotifyChannelCreateParams): Promise<NotifyChannelInfo>;
  updateChannel(params: NotifyChannelUpdateParams): Promise<NotifyChannelInfo>;
  deleteChannel(id: string): Promise<void>;
  testChannel(id: string): Promise<NotifyChannelTestResult>;

  listRoutes(signal?: AbortSignal): Promise<readonly NotifyRouteInfo[]>;
  createRoute(params: NotifyRouteCreateParams): Promise<NotifyRouteInfo>;
  updateRoute(params: NotifyRouteUpdateParams): Promise<NotifyRouteInfo>;
  deleteRoute(id: string): Promise<void>;
  previewRoute(params: NotifyRoutePreviewParams): Promise<NotifyRoutePreviewResult>;

  listSilences(signal?: AbortSignal): Promise<readonly NotifySilenceInfo[]>;
  createSilence(params: NotifySilenceCreateParams): Promise<NotifySilenceInfo>;
  updateSilence(params: NotifySilenceUpdateParams): Promise<NotifySilenceInfo>;
  deleteSilence(id: string): Promise<void>;

  listInhibits(signal?: AbortSignal): Promise<readonly NotifyInhibitInfo[]>;
  createInhibit(params: NotifyInhibitCreateParams): Promise<NotifyInhibitInfo>;
  updateInhibit(params: NotifyInhibitUpdateParams): Promise<NotifyInhibitInfo>;
  deleteInhibit(id: string): Promise<void>;
}

export function createControlAlertDeliverySource(transport: ControlTransport): AlertDeliverySource {
  return {
    async pipelineStatus(signal) {
      const { result } = await transport.call("notify.pipeline.status", {}, { signal });
      return result;
    },
    async listDeliveries(params, signal) {
      const { result } = await transport.call("notify.delivery.list", params, { signal });
      return result;
    },
    async getDelivery(id, signal) {
      const { result } = await transport.call("notify.delivery.get", { id }, { signal });
      return result;
    },
    async replayDeliveries(ids) {
      const { result } = await transport.call("notify.delivery.replay", { ids: [...ids] });
      return result;
    },
    async discardDeliveries(ids, reason) {
      const { result } = await transport.call("notify.delivery.discard", {
        ids: [...ids],
        ...(reason ? { reason } : {}),
      });
      return result;
    },

    async listChannels(signal) {
      const { result } = await transport.call("notify.channel.list", {}, { signal });
      return result.channels;
    },
    async createChannel(params) {
      const { result } = await transport.call("notify.channel.create", params);
      return result;
    },
    async updateChannel(params) {
      const { result } = await transport.call("notify.channel.update", params);
      return result;
    },
    async deleteChannel(id) {
      await transport.call("notify.channel.delete", { id });
    },
    async testChannel(id) {
      const { result } = await transport.call("notify.channel.test", { id });
      return result;
    },

    async listRoutes(signal) {
      const { result } = await transport.call("notify.route.list", {}, { signal });
      return result.routes;
    },
    async createRoute(params) {
      const { result } = await transport.call("notify.route.create", params);
      return result;
    },
    async updateRoute(params) {
      const { result } = await transport.call("notify.route.update", params);
      return result;
    },
    async deleteRoute(id) {
      await transport.call("notify.route.delete", { id });
    },
    async previewRoute(params) {
      const { result } = await transport.call("notify.route.preview", params);
      return result;
    },

    async listSilences(signal) {
      const { result } = await transport.call("notify.silence.list", {}, { signal });
      return result.silences;
    },
    async createSilence(params) {
      const { result } = await transport.call("notify.silence.create", params);
      return result;
    },
    async updateSilence(params) {
      const { result } = await transport.call("notify.silence.update", params);
      return result;
    },
    async deleteSilence(id) {
      await transport.call("notify.silence.delete", { id });
    },

    async listInhibits(signal) {
      const { result } = await transport.call("notify.inhibit.list", {}, { signal });
      return result.rules;
    },
    async createInhibit(params) {
      const { result } = await transport.call("notify.inhibit.create", params);
      return result;
    },
    async updateInhibit(params) {
      const { result } = await transport.call("notify.inhibit.update", params);
      return result;
    },
    async deleteInhibit(id) {
      await transport.call("notify.inhibit.delete", { id });
    },
  };
}

declare module "../../ports/sources-context" {
  interface AppSourceRegistry {
    alertDelivery: AlertDeliverySource;
  }
}
