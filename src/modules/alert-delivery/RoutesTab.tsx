import { useMemo, useState } from "react";
import { Info, Pencil, Plus, Trash2 } from "lucide-react";
import type { NotifyChannelInfo, NotifyRouteInfo } from "../../contract/contract";
import { useI18n } from "../../i18n/i18n-context";
import { Skeleton } from "../../components/base/Skeleton";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { ConfirmButton } from "../../components/base/ConfirmButton";
import { Switch } from "../../components/base/Switch";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { EmptyState } from "../../components/composite/EmptyState";
import { formatMatchersSummary, parseListItems } from "./model";
import {
  useChannelsQuery,
  useCreateRouteMutation,
  useDeleteRouteMutation,
  useRoutesQuery,
  useUpdateRouteMutation,
} from "./query";
import { checkRouteDraft, emptyRouteDraft, routeToDraft, type RouteDraft } from "./route-draft";
import { RouteFormDialog, type RouteEditing } from "./RouteFormDialog";
import { RoutePreviewPanel } from "./RoutePreviewPanel";

export function RoutesTab() {
  const { t } = useI18n();
  const routesQ = useRoutesQuery();
  const channelsQ = useChannelsQuery();
  const createMut = useCreateRouteMutation();
  const updateMut = useUpdateRouteMutation();
  const deleteMut = useDeleteRouteMutation();

  const [editing, setEditing] = useState<RouteEditing | null>(null);
  const [draft, setDraft] = useState<RouteDraft>(emptyRouteDraft);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const channels = useMemo(() => channelsQ.data ?? [], [channelsQ.data]);
  const routes = useMemo(() => routesQ.data ?? [], [routesQ.data]);

  const channelById = useMemo(() => {
    const m = new Map<string, NotifyChannelInfo>();
    for (const c of channels) m.set(c.id, c);
    return m;
  }, [channels]);

  const routeById = useMemo(() => {
    const m = new Map<string, NotifyRouteInfo>();
    for (const r of routes) m.set(r.id, r);
    return m;
  }, [routes]);

  const enabledRoutesCount = useMemo(() => routes.filter((r) => r.enabled).length, [routes]);

  const closeModal = () => {
    setEditing(null);
    setSubmitAttempted(false);
  };

  const openCreate = () => {
    setDraft(emptyRouteDraft());
    setSubmitAttempted(false);
    setEditing({ mode: "create" });
  };

  const openEdit = (info: NotifyRouteInfo) => {
    setDraft(routeToDraft(info));
    setSubmitAttempted(false);
    setEditing({ mode: "edit", info });
  };

  const submitRoute = async () => {
    if (!editing) return;
    setSubmitAttempted(true);
    const { isValid, priorityVal, groupWaitVal, repeatIntervalVal, escalateAfterVal } = checkRouteDraft(draft);
    if (!isValid || priorityVal === null || groupWaitVal === null || repeatIntervalVal === null || escalateAfterVal === null) {
      return;
    }
    const groupBy = parseListItems(draft.groupByText);
    const payload = {
      name: draft.name.trim(),
      priority: priorityVal,
      enabled: draft.enabled,
      matchers: [...draft.matchers],
      channel_ids: [...draft.channelIds],
      continue_chain: draft.continueChain,
      group_by: groupBy,
      group_wait_sec: groupWaitVal,
      repeat_interval_sec: repeatIntervalVal,
      escalate_after_sec: escalateAfterVal,
      escalate_channel_ids: escalateAfterVal > 0 ? [...draft.escalateChannelIds] : [],
    };
    const ok =
      editing.mode === "create"
        ? await createMut.run(payload)
        : await updateMut.run({ id: editing.info.id, ...payload });
    if (ok) closeModal();
  };

  const columns: Column<NotifyRouteInfo>[] = [
    {
      key: "priority",
      header: t("alertDelivery.routes.col.priority"),
      className: "w-20",
      cell: (row) => <span className="font-mono text-xs text-fg tabular-nums">{row.priority}</span>,
    },
    {
      key: "name",
      header: t("alertDelivery.routes.col.name"),
      cell: (row) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-medium text-fg">{row.name}</span>
          {row.continue_chain ? (
            <span className="text-2xs text-fg-tertiary">{t("alertDelivery.routes.continueChain")}</span>
          ) : null}
        </div>
      ),
    },
    {
      key: "matchers",
      header: t("alertDelivery.routes.col.matchers"),
      cell: (row) =>
        row.matchers.length === 0 ? (
          <Badge tone="neutral">{t("alertDelivery.routes.allSignals")}</Badge>
        ) : (
          <span className="block max-w-64 truncate font-mono text-2xs text-fg-secondary" title={formatMatchersSummary(row.matchers)}>
            {formatMatchersSummary(row.matchers)}
          </span>
        ),
    },
    {
      key: "channels",
      header: t("alertDelivery.routes.col.channels"),
      cell: (row) => (
        <div className="flex flex-wrap gap-1">
          {row.channel_ids.map((id) => (
            <Badge key={id} tone="accent">
              {channelById.get(id)?.name ?? id}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      key: "escalation",
      header: t("alertDelivery.routes.col.escalation"),
      cell: (row) =>
        row.escalate_after_sec && row.escalate_channel_ids?.length ? (
          <Badge tone="warning">
            {t("alertDelivery.routes.escalationSummary", {
              sec: row.escalate_after_sec,
              count: row.escalate_channel_ids.length,
            })}
          </Badge>
        ) : (
          <span className="text-xs text-fg-tertiary">{t("alertDelivery.routes.noEscalation")}</span>
        ),
    },
    {
      key: "enabled",
      header: t("alertDelivery.routes.col.enabled"),
      cell: (row) => (
        <Switch
          label=""
          checked={row.enabled}
          disabled={updateMut.isPending}
          onCheckedChange={(checked) => void updateMut.run({ id: row.id, enabled: checked })}
        />
      ),
    },
    {
      key: "actions",
      header: t("alertDelivery.routes.col.actions"),
      cell: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Button type="button" variant="ghost" size="sm" aria-label={t("alertDelivery.routes.edit")} onClick={() => openEdit(row)}>
            <Pencil aria-hidden className="size-3.5" />
          </Button>
          <ConfirmButton
            variant="ghost"
            size="sm"
            question={t("alertDelivery.routes.deleteConfirm", { name: row.name })}
            onConfirm={() => void deleteMut.run(row.id)}
          >
            <Trash2 aria-hidden className="size-3.5 text-state-danger" />
          </ConfirmButton>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* 显式路由语义提示：无启用路由时清晰引导管理员创建路由或使用预览器 */}
      {!routesQ.isPending && enabledRoutesCount === 0 ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-(--card-radius) border border-line-subtle bg-(--card-bg) px-4 py-3 text-xs"
        >
          <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-fg-secondary" />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="font-medium text-fg">{t("alertDelivery.routes.noActiveNoticeTitle")}</p>
            <p className="text-fg-secondary">{t("alertDelivery.routes.noActiveNoticeBody")}</p>
          </div>
          <Button type="button" variant="primary" size="sm" onClick={openCreate}>
            <Plus aria-hidden className="size-3.5" />
            {t("alertDelivery.routes.create")}
          </Button>
        </div>
      ) : (
        <div className="flex items-center justify-end">
          <Button type="button" variant="primary" size="sm" onClick={openCreate}>
            <Plus aria-hidden className="size-3.5" />
            {t("alertDelivery.routes.create")}
          </Button>
        </div>
      )}

      {routesQ.isPending ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : (
        <DataTable
          label={t("alertDelivery.routes.tableLabel")}
          columns={columns}
          rows={routes}
          rowKey={(r) => r.id}
          empty={<EmptyState title={t("alertDelivery.routes.empty")} />}
        />
      )}

      <RoutePreviewPanel channelById={channelById} routeById={routeById} />

      {/* 创建 / 编辑路由弹窗 */}
      <RouteFormDialog
        editing={editing}
        draft={draft}
        setDraft={setDraft}
        submitAttempted={submitAttempted}
        channels={channels}
        saving={createMut.isPending || updateMut.isPending}
        onClose={closeModal}
        onSave={() => void submitRoute()}
      />
    </div>
  );
}
