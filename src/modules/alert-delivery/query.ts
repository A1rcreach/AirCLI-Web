import { useQuery } from "@tanstack/react-query";
import { queryKeys, useActionMutation } from "../../api";
import { useSources } from "../../app/sources-context";
import { useI18n } from "../../i18n/i18n-context";
import type {
  NotifyChannelCreateParams,
  NotifyChannelUpdateParams,
  NotifyDeliveryListParams,
  NotifyInhibitCreateParams,
  NotifyInhibitUpdateParams,
  NotifyRouteCreateParams,
  NotifyRoutePreviewParams,
  NotifyRouteUpdateParams,
  NotifySilenceCreateParams,
  NotifySilenceUpdateParams,
} from "../../contract/contract";

export function usePipelineStatusQuery() {
  const source = useSources().alertDelivery;
  return useQuery({
    queryKey: queryKeys.hub.alertDelivery.pipelineStatus,
    queryFn: () => source.pipelineStatus(),
  });
}

export function useDeliveriesQuery(params: NotifyDeliveryListParams) {
  const source = useSources().alertDelivery;
  return useQuery({
    queryKey: queryKeys.hub.alertDelivery.deliveries(params),
    queryFn: () => source.listDeliveries(params),
  });
}

export function useDeliveryDetailQuery(id: string | null) {
  const source = useSources().alertDelivery;
  return useQuery({
    queryKey: queryKeys.hub.alertDelivery.deliveryDetail(id ?? ""),
    queryFn: () => source.getDelivery(id!),
    enabled: id !== null && id.length > 0,
  });
}

export function useChannelsQuery() {
  const source = useSources().alertDelivery;
  return useQuery({
    queryKey: queryKeys.hub.alertDelivery.channels,
    queryFn: () => source.listChannels(),
  });
}

export function useRoutesQuery() {
  const source = useSources().alertDelivery;
  return useQuery({
    queryKey: queryKeys.hub.alertDelivery.routes,
    queryFn: () => source.listRoutes(),
  });
}

export function useSilencesQuery() {
  const source = useSources().alertDelivery;
  return useQuery({
    queryKey: queryKeys.hub.alertDelivery.silences,
    queryFn: () => source.listSilences(),
  });
}

export function useInhibitsQuery() {
  const source = useSources().alertDelivery;
  return useQuery({
    queryKey: queryKeys.hub.alertDelivery.inhibits,
    queryFn: () => source.listInhibits(),
  });
}

export function useReplayDeliveriesMutation() {
  const source = useSources().alertDelivery;
  const { t } = useI18n();
  return useActionMutation({
    mutationFn: (ids: readonly string[]) => source.replayDeliveries(ids),
    success: (_data, ids) => t("alertDelivery.deliveries.replaySuccess", { count: ids.length }),
    invalidate: [queryKeys.hub.alertDelivery.all],
  });
}

export function useDiscardDeliveriesMutation() {
  const source = useSources().alertDelivery;
  const { t } = useI18n();
  return useActionMutation({
    mutationFn: (vars: { ids: readonly string[]; reason?: string }) => source.discardDeliveries(vars.ids, vars.reason),
    success: (_data, vars) => t("alertDelivery.deliveries.discardSuccess", { count: vars.ids.length }),
    invalidate: [queryKeys.hub.alertDelivery.all],
  });
}

export function useCreateChannelMutation() {
  const source = useSources().alertDelivery;
  const { t } = useI18n();
  return useActionMutation({
    mutationFn: (params: NotifyChannelCreateParams) => source.createChannel(params),
    success: () => t("alertDelivery.channels.created"),
    invalidate: [queryKeys.hub.alertDelivery.channels, queryKeys.hub.alertDelivery.pipelineStatus],
  });
}

export function useUpdateChannelMutation() {
  const source = useSources().alertDelivery;
  const { t } = useI18n();
  return useActionMutation({
    mutationFn: (params: NotifyChannelUpdateParams) => source.updateChannel(params),
    success: () => t("alertDelivery.channels.updated"),
    invalidate: [queryKeys.hub.alertDelivery.channels, queryKeys.hub.alertDelivery.pipelineStatus],
  });
}

export function useDeleteChannelMutation() {
  const source = useSources().alertDelivery;
  const { t } = useI18n();
  return useActionMutation({
    mutationFn: (id: string) => source.deleteChannel(id),
    success: () => t("alertDelivery.channels.deleted"),
    invalidate: [queryKeys.hub.alertDelivery.channels, queryKeys.hub.alertDelivery.pipelineStatus],
  });
}

export function useTestChannelMutation() {
  const source = useSources().alertDelivery;
  return useActionMutation({
    mutationFn: (id: string) => source.testChannel(id),
    errorToast: true,
  });
}

export function useCreateRouteMutation() {
  const source = useSources().alertDelivery;
  const { t } = useI18n();
  return useActionMutation({
    mutationFn: (params: NotifyRouteCreateParams) => source.createRoute(params),
    success: () => t("alertDelivery.routes.created"),
    invalidate: [queryKeys.hub.alertDelivery.routes],
  });
}

export function useUpdateRouteMutation() {
  const source = useSources().alertDelivery;
  const { t } = useI18n();
  return useActionMutation({
    mutationFn: (params: NotifyRouteUpdateParams) => source.updateRoute(params),
    success: () => t("alertDelivery.routes.updated"),
    invalidate: [queryKeys.hub.alertDelivery.routes],
  });
}

export function useDeleteRouteMutation() {
  const source = useSources().alertDelivery;
  const { t } = useI18n();
  return useActionMutation({
    mutationFn: (id: string) => source.deleteRoute(id),
    success: () => t("alertDelivery.routes.deleted"),
    invalidate: [queryKeys.hub.alertDelivery.routes],
  });
}

export function usePreviewRouteMutation() {
  const source = useSources().alertDelivery;
  return useActionMutation({
    mutationFn: (params: NotifyRoutePreviewParams) => source.previewRoute(params),
    errorToast: true,
  });
}

export function useCreateSilenceMutation() {
  const source = useSources().alertDelivery;
  const { t } = useI18n();
  return useActionMutation({
    mutationFn: (params: NotifySilenceCreateParams) => source.createSilence(params),
    success: () => t("alertDelivery.silences.created"),
    invalidate: [queryKeys.hub.alertDelivery.silences],
  });
}

export function useUpdateSilenceMutation() {
  const source = useSources().alertDelivery;
  return useActionMutation({
    mutationFn: (params: NotifySilenceUpdateParams) => source.updateSilence(params),
    invalidate: [queryKeys.hub.alertDelivery.silences],
  });
}

export function useDeleteSilenceMutation() {
  const source = useSources().alertDelivery;
  const { t } = useI18n();
  return useActionMutation({
    mutationFn: (id: string) => source.deleteSilence(id),
    success: () => t("alertDelivery.silences.deleted"),
    invalidate: [queryKeys.hub.alertDelivery.silences],
  });
}

export function useCreateInhibitMutation() {
  const source = useSources().alertDelivery;
  const { t } = useI18n();
  return useActionMutation({
    mutationFn: (params: NotifyInhibitCreateParams) => source.createInhibit(params),
    success: () => t("alertDelivery.inhibits.created"),
    invalidate: [queryKeys.hub.alertDelivery.inhibits],
  });
}

export function useUpdateInhibitMutation() {
  const source = useSources().alertDelivery;
  const { t } = useI18n();
  return useActionMutation({
    mutationFn: (params: NotifyInhibitUpdateParams) => source.updateInhibit(params),
    success: () => t("alertDelivery.inhibits.updated"),
    invalidate: [queryKeys.hub.alertDelivery.inhibits],
  });
}

export function useDeleteInhibitMutation() {
  const source = useSources().alertDelivery;
  const { t } = useI18n();
  return useActionMutation({
    mutationFn: (id: string) => source.deleteInhibit(id),
    success: () => t("alertDelivery.inhibits.deleted"),
    invalidate: [queryKeys.hub.alertDelivery.inhibits],
  });
}
