import type { ControlTransport } from "../../control";
import type {
  NotifyChannelCreateParams,
  NotifyChannelInfo,
  NotifyChannelListResult,
  NotifyChannelTestResult,
  NotifyChannelUpdateParams,
  NotifyDeliveryBatchResult,
  NotifyDeliveryGetResult,
  NotifyDeliveryListParams,
  NotifyDeliveryListResult,
  NotifyInhibitCreateParams,
  NotifyInhibitInfo,
  NotifyInhibitListResult,
  NotifyInhibitUpdateParams,
  NotifyPipelineStatusResult,
  NotifyRouteCreateParams,
  NotifyRouteInfo,
  NotifyRouteListResult,
  NotifyRoutePreviewParams,
  NotifyRoutePreviewResult,
  NotifyRouteUpdateParams,
  NotifySilenceCreateParams,
  NotifySilenceInfo,
  NotifySilenceListResult,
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
      const { result } = await transport.call<NotifyPipelineStatusResult>("notify.pipeline.status", {}, { signal });
      return result;
    },
    async listDeliveries(params, signal) {
      const { result } = await transport.call<NotifyDeliveryListResult>("notify.delivery.list", params, { signal });
      return result;
    },
    async getDelivery(id, signal) {
      const { result } = await transport.call<NotifyDeliveryGetResult>("notify.delivery.get", { id }, { signal });
      return result;
    },
    async replayDeliveries(ids) {
      const { result } = await transport.call<NotifyDeliveryBatchResult>("notify.delivery.replay", { ids: [...ids] });
      return result;
    },
    async discardDeliveries(ids, reason) {
      const { result } = await transport.call<NotifyDeliveryBatchResult>("notify.delivery.discard", {
        ids: [...ids],
        ...(reason ? { reason } : {}),
      });
      return result;
    },

    async listChannels(signal) {
      const { result } = await transport.call<NotifyChannelListResult>("notify.channel.list", {}, { signal });
      return result.channels;
    },
    async createChannel(params) {
      const { result } = await transport.call<NotifyChannelInfo>("notify.channel.create", params);
      return result;
    },
    async updateChannel(params) {
      const { result } = await transport.call<NotifyChannelInfo>("notify.channel.update", params);
      return result;
    },
    async deleteChannel(id) {
      await transport.call("notify.channel.delete", { id });
    },
    async testChannel(id) {
      const { result } = await transport.call<NotifyChannelTestResult>("notify.channel.test", { id });
      return result;
    },

    async listRoutes(signal) {
      const { result } = await transport.call<NotifyRouteListResult>("notify.route.list", {}, { signal });
      return result.routes;
    },
    async createRoute(params) {
      const { result } = await transport.call<NotifyRouteInfo>("notify.route.create", params);
      return result;
    },
    async updateRoute(params) {
      const { result } = await transport.call<NotifyRouteInfo>("notify.route.update", params);
      return result;
    },
    async deleteRoute(id) {
      await transport.call("notify.route.delete", { id });
    },
    async previewRoute(params) {
      const { result } = await transport.call<NotifyRoutePreviewResult>("notify.route.preview", params);
      return result;
    },

    async listSilences(signal) {
      const { result } = await transport.call<NotifySilenceListResult>("notify.silence.list", {}, { signal });
      return result.silences;
    },
    async createSilence(params) {
      const { result } = await transport.call<NotifySilenceInfo>("notify.silence.create", params);
      return result;
    },
    async updateSilence(params) {
      const { result } = await transport.call<NotifySilenceInfo>("notify.silence.update", params);
      return result;
    },
    async deleteSilence(id) {
      await transport.call("notify.silence.delete", { id });
    },

    async listInhibits(signal) {
      const { result } = await transport.call<NotifyInhibitListResult>("notify.inhibit.list", {}, { signal });
      return result.rules;
    },
    async createInhibit(params) {
      const { result } = await transport.call<NotifyInhibitInfo>("notify.inhibit.create", params);
      return result;
    },
    async updateInhibit(params) {
      const { result } = await transport.call<NotifyInhibitInfo>("notify.inhibit.update", params);
      return result;
    },
    async deleteInhibit(id) {
      await transport.call("notify.inhibit.delete", { id });
    },
  };
}
