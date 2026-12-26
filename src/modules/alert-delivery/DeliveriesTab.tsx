import { useMemo, useState } from "react";
import { Activity, AlertTriangle, Clock, Layers, RefreshCw, RotateCcw, ServerCrash, Trash2 } from "lucide-react";
import type { NotifyChannelInfo, NotifyDeliveryInfo } from "../../contract/contract";
import { useI18n } from "../../i18n/i18n-context";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { DELIVERY_STATES, deliveryStateTone, isDeliveryState, type DeliveryState } from "../../primitive/status";
import { Skeleton } from "../../components/base/Skeleton";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { CursorPager } from "../../domain-ui/composite/CursorPager";
import { AttemptTimeline } from "../../domain-ui/composite/AttemptTimeline";
import { EmptyState } from "../../components/composite/EmptyState";
import { Time } from "../../domain-ui/composite/Time";
import { FormDialogFooter } from "./FormPrimitives";
import { DELIVERY_BATCH_LIMIT } from "./model";
import {
  useChannelsQuery,
  useDeliveriesQuery,
  useDeliveryDetailQuery,
  useDiscardDeliveriesMutation,
  usePipelineStatusQuery,
  useReplayDeliveriesMutation,
} from "./query";

const PAGE_SIZE = 25;

const STATE_LABEL_KEY = {
  queued: "alertDelivery.state.queued",
  leased: "alertDelivery.state.leased",
  sent: "alertDelivery.state.sent",
  failed: "alertDelivery.state.failed",
  dead: "alertDelivery.state.dead",
  cancelled: "alertDelivery.state.cancelled",
} as const satisfies Record<DeliveryState, Parameters<ReturnType<typeof useI18n>["t"]>[0]>;

export function DeliveriesTab() {
  const { t } = useI18n();
  const now = useNow();

  const [stateFilter, setStateFilter] = useState<string>("");
  const [channelFilter, setChannelFilter] = useState<string>("");
  // 不透明游标栈：cursorStack[pageIndex] 为当前页 cursor（首页为 undefined）
  const [cursorStack, setCursorStack] = useState<readonly (string | undefined)[]>([undefined]);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [batchAction, setBatchAction] = useState<"replay" | "discard" | null>(null);
  const [discardReason, setDiscardReason] = useState("");

  const currentCursor = cursorStack[cursorStack.length - 1];
  const pageIndex = cursorStack.length;

  const listParams = useMemo(
    () => ({
      ...(stateFilter ? { state: stateFilter } : {}),
      ...(channelFilter ? { channel_id: channelFilter } : {}),
      ...(currentCursor ? { cursor: currentCursor } : {}),
      limit: PAGE_SIZE,
    }),
    [stateFilter, channelFilter, currentCursor],
  );

  const statusQ = usePipelineStatusQuery();
  const deliveriesQ = useDeliveriesQuery(listParams);
  const channelsQ = useChannelsQuery();
  const detailQ = useDeliveryDetailQuery(activeId);
  const replayMut = useReplayDeliveriesMutation();
  const discardMut = useDiscardDeliveriesMutation();

  const channelNameById = useMemo(() => {
    const map = new Map<string, NotifyChannelInfo>();
    for (const ch of channelsQ.data ?? []) map.set(ch.id, ch);
    return map;
  }, [channelsQ.data]);

  const rows = deliveriesQ.data?.deliveries ?? [];
  const nextCursor = deliveriesQ.data?.next_cursor;

  const resetPaging = () => {
    setCursorStack([undefined]);
    setSelectedIds(new Set());
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else if (next.size < DELIVERY_BATCH_LIMIT) {
        next.add(id);
      }
      return next;
    });
  };

  const runBatch = async () => {
    const ids = [...selectedIds].slice(0, DELIVERY_BATCH_LIMIT);
    if (ids.length === 0 || !batchAction) return;
    const ok =
      batchAction === "replay"
        ? await replayMut.run(ids)
        : await discardMut.run({ ids, reason: discardReason.trim() || undefined });
    if (ok) {
      resetPaging();
      setBatchAction(null);
      setDiscardReason("");
    }
  };

  const detailState = detailQ.data?.delivery.state;
  const canReplayOne = detailState === "dead";
  const canDiscardOne = detailState === "dead" || detailState === "queued" || detailState === "failed";

  const queuedCount = statusQ.data?.queue_by_state?.queued ?? 0;
  const kpiItems = [
    { label: t("alertDelivery.kpi.activeSignals"), value: statusQ.data?.active_signals ?? 0, icon: Activity },
    { label: t("alertDelivery.kpi.queued"), value: queuedCount, icon: Clock },
    { label: t("alertDelivery.kpi.dead"), value: statusQ.data?.dead_count ?? 0, icon: AlertTriangle, dotDanger: (statusQ.data?.dead_count ?? 0) > 0 },
    { label: t("alertDelivery.kpi.spokeLag"), value: statusQ.data?.spoke_lag_max ?? 0, icon: Layers },
    { label: t("alertDelivery.kpi.spokeOverflow"), value: statusQ.data?.spoke_overflow_nodes ?? 0, icon: ServerCrash, dotDanger: (statusQ.data?.spoke_overflow_nodes ?? 0) > 0 },
  ];

  const columns: Column<NotifyDeliveryInfo>[] = [
    {
      key: "select",
      header: "",
      className: "w-10",
      cell: (row) => (
        <input
          type="checkbox"
          aria-label={t("alertDelivery.deliveries.col.select")}
          checked={selectedIds.has(row.id)}
          disabled={!selectedIds.has(row.id) && selectedIds.size >= DELIVERY_BATCH_LIMIT}
          onClick={(e) => e.stopPropagation()}
          onChange={() => toggleSelect(row.id)}
          className="size-3.5 rounded border-line accent-accent"
        />
      ),
    },
    {
      key: "state",
      header: t("alertDelivery.deliveries.col.state"),
      cell: (row) => (
        <Badge tone={deliveryStateTone(row.state)} dot>
          {isDeliveryState(row.state) ? t(STATE_LABEL_KEY[row.state]) : row.state}
        </Badge>
      ),
    },
    {
      key: "channel",
      header: t("alertDelivery.deliveries.col.channel"),
      cell: (row) => {
        const ch = channelNameById.get(row.channel_id);
        return (
          <span className="font-medium text-fg" title={row.channel_id}>
            {ch ? ch.name : row.channel_id}
          </span>
        );
      },
    },
    {
      key: "group",
      header: t("alertDelivery.deliveries.col.group"),
      cell: (row) => <span className="block max-w-56 truncate font-mono text-xs text-fg-secondary" title={row.group_key}>{row.group_key}</span>,
    },
    {
      key: "attempt",
      header: t("alertDelivery.deliveries.col.attempt"),
      className: "w-20",
      cell: (row) => <span className="font-mono text-xs text-fg-secondary tabular-nums">{row.attempt}</span>,
    },
    {
      key: "error",
      header: t("alertDelivery.deliveries.col.error"),
      cell: (row) =>
        row.last_error ? (
          <span className="block max-w-64 truncate font-mono text-2xs text-fg-secondary" title={row.last_error}>
            {row.last_error}
          </span>
        ) : (
          <span className="text-fg-tertiary">—</span>
        ),
    },
    {
      key: "updated",
      header: t("alertDelivery.deliveries.col.updated"),
      className: "w-32",
      cell: (row) => <Time ts={unixSeconds(row.updated_at)} now={now} />,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* 紧凑 5 列发丝线分隔 KPI 条：纯主墨色数字、无彩色晕染、无框套框 */}
      <section
        aria-label={t("alertDelivery.kpi.aria")}
        className="grid grid-cols-2 divide-y divide-line-subtle rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) shadow-(--card-shadow) narrow:grid-cols-5 narrow:divide-x narrow:divide-y-0"
      >
        {kpiItems.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="flex flex-col gap-1 px-4 py-3">
              <div className="flex items-center gap-1.5 text-2xs text-fg-tertiary">
                <Icon aria-hidden className="size-3.5 shrink-0" />
                <span className="truncate">{item.label}</span>
                {item.dotDanger ? <span aria-hidden className="ml-auto size-1.5 shrink-0 rounded-full bg-state-danger" /> : null}
              </div>
              {statusQ.isPending ? (
                <Skeleton className="h-6 w-12" />
              ) : (
                <p className="font-mono text-xl font-semibold tracking-tight text-fg tabular-nums">{item.value}</p>
              )}
            </div>
          );
        })}
      </section>

      {/* 筛选条与批量操作条 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={t("alertDelivery.deliveries.col.state")}
            value={stateFilter}
            onChange={(e) => {
              setStateFilter(e.target.value);
              resetPaging();
            }}
            className="h-8 rounded-md border border-line bg-page px-2.5 text-xs text-fg focus:border-accent focus:outline-none"
          >
            <option value="">{t("alertDelivery.state.all")}</option>
            {DELIVERY_STATES.map((s) => (
              <option key={s} value={s}>
                {t(STATE_LABEL_KEY[s])}
              </option>
            ))}
          </select>

          <select
            aria-label={t("alertDelivery.deliveries.filterChannel")}
            value={channelFilter}
            onChange={(e) => {
              setChannelFilter(e.target.value);
              resetPaging();
            }}
            className="h-8 rounded-md border border-line bg-page px-2.5 text-xs text-fg focus:border-accent focus:outline-none"
          >
            <option value="">{t("alertDelivery.deliveries.allChannels")}</option>
            {(channelsQ.data ?? []).map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.name}
              </option>
            ))}
          </select>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              void statusQ.refetch();
              void deliveriesQ.refetch();
            }}
          >
            <RefreshCw aria-hidden className="size-3.5" />
            {t("alertDelivery.deliveries.refresh")}
          </Button>
        </div>

        {selectedIds.size > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-fg-secondary">
              {t("alertDelivery.deliveries.selectedCount", { count: selectedIds.size })}
            </span>
            {selectedIds.size >= DELIVERY_BATCH_LIMIT ? (
              <span className="text-2xs text-state-warning">{t("alertDelivery.deliveries.limitWarning")}</span>
            ) : null}
            <Button type="button" variant="secondary" size="sm" onClick={() => setBatchAction("replay")}>
              <RotateCcw aria-hidden className="size-3.5" />
              {t("alertDelivery.deliveries.batchReplay")}
            </Button>
            <Button type="button" variant="danger" size="sm" onClick={() => setBatchAction("discard")}>
              <Trash2 aria-hidden className="size-3.5" />
              {t("alertDelivery.deliveries.batchDiscard")}
            </Button>
          </div>
        ) : null}
      </div>

      {/* 投递流水表 + 独立轻量 CursorPager */}
      {deliveriesQ.isPending ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : (
        <>
          <DataTable
            label={t("alertDelivery.deliveries.tableLabel")}
            columns={columns}
            rows={rows}
            rowKey={(r) => r.id}
            selectedKey={activeId}
            onSelect={(r) => setActiveId(r.id)}
            rowTone={(r) => (r.state === "dead" ? "danger" : r.state === "cancelled" ? "muted" : undefined)}
            empty={<EmptyState title={t("alertDelivery.deliveries.empty")} />}
          />
          <CursorPager
            page={pageIndex}
            itemCount={rows.length}
            hasPrev={cursorStack.length > 1}
            hasNext={Boolean(nextCursor)}
            loading={deliveriesQ.isFetching}
            onPrev={() => setCursorStack((s) => (s.length > 1 ? s.slice(0, -1) : s))}
            onNext={() => {
              if (nextCursor) setCursorStack((s) => [...s, nextCursor]);
            }}
            onReset={resetPaging}
          />
        </>
      )}

      {/* 投递详情抽屉：含 AttemptTimeline 与单条重放/放弃 */}
      <Dialog
        open={activeId !== null}
        onOpenChange={(open) => {
          if (!open) setActiveId(null);
        }}
      >
        <DialogContent
          title={t("alertDelivery.deliveries.detailTitle")}
          width="lg"
          footer={
            activeId ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!canReplayOne || replayMut.isPending}
                  onClick={async () => {
                    const ok = await replayMut.run([activeId]);
                    if (ok) void detailQ.refetch();
                  }}
                >
                  <RotateCcw aria-hidden className="size-3.5" />
                  {t("alertDelivery.deliveries.replayOne")}
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  disabled={!canDiscardOne || discardMut.isPending}
                  onClick={async () => {
                    const ok = await discardMut.run({ ids: [activeId] });
                    if (ok) setActiveId(null);
                  }}
                >
                  <Trash2 aria-hidden className="size-3.5" />
                  {t("alertDelivery.deliveries.discardOne")}
                </Button>
              </>
            ) : undefined
          }
        >
          {detailQ.isPending ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-20 w-full" />
            </div>
          ) : detailQ.data ? (
            <div className="flex flex-col gap-4">
              <dl className="grid grid-cols-1 gap-x-4 gap-y-2 border-b border-line-subtle pb-3 text-xs narrow:grid-cols-2">
                <div>
                  <dt className="text-fg-tertiary">{t("alertDelivery.deliveries.detailId")}</dt>
                  <dd className="font-mono text-fg">{detailQ.data.delivery.id}</dd>
                </div>
                <div>
                  <dt className="text-fg-tertiary">{t("alertDelivery.deliveries.col.state")}</dt>
                  <dd className="mt-0.5">
                    <Badge tone={deliveryStateTone(detailQ.data.delivery.state)} dot>
                      {isDeliveryState(detailQ.data.delivery.state)
                        ? t(STATE_LABEL_KEY[detailQ.data.delivery.state])
                        : detailQ.data.delivery.state}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-fg-tertiary">{t("alertDelivery.deliveries.detailSignal")}</dt>
                  <dd className="font-mono text-fg">{detailQ.data.delivery.signal_id}</dd>
                </div>
                <div>
                  <dt className="text-fg-tertiary">{t("alertDelivery.deliveries.detailGroup")}</dt>
                  <dd className="font-mono break-all text-fg">{detailQ.data.delivery.group_key}</dd>
                </div>
                {detailQ.data.delivery.next_attempt_at > 0 ? (
                  <div>
                    <dt className="text-fg-tertiary">{t("alertDelivery.deliveries.detailNextAttempt")}</dt>
                    <dd className="text-fg">
                      <Time ts={unixSeconds(detailQ.data.delivery.next_attempt_at)} now={now} />
                    </dd>
                  </div>
                ) : null}
              </dl>
              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-medium text-fg">{t("alertDelivery.deliveries.detailAttempts")}</h3>
                <AttemptTimeline attempts={detailQ.data.attempts} now={now} />
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* 批量操作确认弹窗 */}
      <Dialog
        open={batchAction !== null}
        onOpenChange={(open) => {
          if (!open) {
            setBatchAction(null);
            setDiscardReason("");
          }
        }}
      >
        <DialogContent
          title={
            batchAction === "replay"
              ? t("alertDelivery.deliveries.batchReplay")
              : t("alertDelivery.deliveries.batchDiscard")
          }
          footer={
            <FormDialogFooter
              onCancel={() => {
                setBatchAction(null);
                setDiscardReason("");
              }}
              onSave={() => void runBatch()}
              saveDisabled={replayMut.isPending || discardMut.isPending}
              saveLabel={t("alertDelivery.confirm")}
              saveVariant={batchAction === "discard" ? "danger" : "primary"}
            />
          }
        >
          <div className="flex flex-col gap-3">
            <p className="text-sm text-fg-secondary">
              {batchAction === "replay"
                ? t("alertDelivery.deliveries.batchReplayConfirm", { count: selectedIds.size })
                : t("alertDelivery.deliveries.batchDiscardConfirm", { count: selectedIds.size })}
            </p>
            {batchAction === "discard" ? (
              <input
                type="text"
                value={discardReason}
                onChange={(e) => setDiscardReason(e.target.value)}
                placeholder={t("alertDelivery.deliveries.discardReason")}
                className="h-9 rounded-md border border-line bg-page px-3 text-xs text-fg placeholder:text-fg-tertiary focus:border-accent focus:outline-none"
              />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
