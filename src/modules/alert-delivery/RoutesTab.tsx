import { useMemo, useState } from "react";
import { Compass, Info, Pencil, Play, Plus, Trash2 } from "lucide-react";
import type {
  NotifyChannelInfo,
  NotifyMatcherSpec,
  NotifyRouteInfo,
  NotifyRoutePreviewResult,
} from "../../contract/contract";
import { useI18n } from "../../i18n/i18n-context";
import { Skeleton } from "../../primitive/loading";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { ConfirmButton } from "../../components/base/ConfirmButton";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Switch } from "../../components/base/Switch";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { EmptyState } from "../../components/composite/EmptyState";
import { MatcherEditor } from "../../components/composite/MatcherEditor";
import { validateMatchers } from "../../components/composite/matcher-validation";
import { ChannelChipPicker, FormDialogFooter } from "./FormPrimitives";
import { formatMatchersSummary, parseListItems, parseStrictInt, validateEntityName } from "./model";
import {
  useChannelsQuery,
  useCreateRouteMutation,
  useDeleteRouteMutation,
  usePreviewRouteMutation,
  useRoutesQuery,
  useUpdateRouteMutation,
} from "./query";

const MAX_GROUP_WAIT_SEC = 3600;
const MAX_REPEAT_OR_ESCALATE_SEC = 86400 * 7;

interface RouteDraft {
  name: string;
  priorityText: string;
  enabled: boolean;
  matchers: readonly NotifyMatcherSpec[];
  channelIds: readonly string[];
  continueChain: boolean;
  groupByText: string;
  groupWaitText: string;
  repeatIntervalText: string;
  escalateAfterText: string;
  escalateChannelIds: readonly string[];
}

function emptyRouteDraft(): RouteDraft {
  return {
    name: "",
    priorityText: "100",
    enabled: true,
    matchers: [],
    channelIds: [],
    continueChain: false,
    groupByText: "",
    groupWaitText: "30",
    repeatIntervalText: "3600",
    escalateAfterText: "0",
    escalateChannelIds: [],
  };
}

function routeToDraft(r: NotifyRouteInfo): RouteDraft {
  return {
    name: r.name,
    priorityText: String(r.priority),
    enabled: r.enabled,
    matchers: r.matchers,
    channelIds: r.channel_ids,
    continueChain: r.continue_chain,
    groupByText: (r.group_by ?? []).join(", "),
    groupWaitText: String(r.group_wait_sec),
    repeatIntervalText: String(r.repeat_interval_sec),
    escalateAfterText: String(r.escalate_after_sec ?? 0),
    escalateChannelIds: r.escalate_channel_ids ?? [],
  };
}

interface LabelPair {
  key: string;
  value: string;
}

export function RoutesTab() {
  const { t } = useI18n();
  const routesQ = useRoutesQuery();
  const channelsQ = useChannelsQuery();
  const createMut = useCreateRouteMutation();
  const updateMut = useUpdateRouteMutation();
  const deleteMut = useDeleteRouteMutation();
  const previewMut = usePreviewRouteMutation();

  const [editing, setEditing] = useState<{ mode: "create" } | { mode: "edit"; info: NotifyRouteInfo } | null>(null);
  const [draft, setDraft] = useState<RouteDraft>(emptyRouteDraft);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  // 路由预览器状态
  const [previewLabels, setPreviewLabels] = useState<readonly LabelPair[]>([
    { key: "topic", value: "monitor.alert" },
    { key: "severity", value: "critical" },
  ]);
  const [previewFp, setPreviewFp] = useState("");
  const [previewResult, setPreviewResult] = useState<NotifyRoutePreviewResult | null>(null);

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

  const nameErr = validateEntityName(draft.name);
  const priorityVal = parseStrictInt(draft.priorityText);
  const groupWaitVal = parseStrictInt(draft.groupWaitText);
  const repeatIntervalVal = parseStrictInt(draft.repeatIntervalText);
  const escalateAfterVal = parseStrictInt(draft.escalateAfterText);
  const matcherErrors = validateMatchers(draft.matchers);

  const priorityInvalid = priorityVal === null;
  const groupWaitInvalid = groupWaitVal === null || groupWaitVal < 0 || groupWaitVal > MAX_GROUP_WAIT_SEC;
  const repeatIntervalInvalid =
    repeatIntervalVal === null || repeatIntervalVal < 0 || repeatIntervalVal > MAX_REPEAT_OR_ESCALATE_SEC;
  const escalateAfterInvalid =
    escalateAfterVal === null || escalateAfterVal < 0 || escalateAfterVal > MAX_REPEAT_OR_ESCALATE_SEC;
  const channelsMissing = draft.channelIds.length === 0;
  const escalateChannelsMissing =
    escalateAfterVal !== null && escalateAfterVal > 0 && draft.escalateChannelIds.length === 0;

  const isValid =
    !nameErr &&
    !priorityInvalid &&
    !groupWaitInvalid &&
    !repeatIntervalInvalid &&
    !escalateAfterInvalid &&
    !channelsMissing &&
    !escalateChannelsMissing &&
    matcherErrors.length === 0;

  const submitRoute = async () => {
    if (!editing) return;
    setSubmitAttempted(true);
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

  const runPreview = async () => {
    const labels: Record<string, string> = {};
    for (const p of previewLabels) {
      const k = p.key.trim();
      if (k) labels[k] = p.value;
    }
    try {
      const res = await previewMut.runAsync({
        labels,
        ...(previewFp.trim() ? { fingerprint: previewFp.trim() } : {}),
      });
      setPreviewResult(res);
    } catch {
      // useActionMutation 已弹出错误提示
    }
  };

  const updatePreviewLabels = (updater: (prev: readonly LabelPair[]) => readonly LabelPair[]) => {
    setPreviewLabels(updater);
    setPreviewResult(null);
  };

  const toggleId = (list: readonly string[], id: string): readonly string[] =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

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

      {/* 交互式路由预览器（Dry-Run） */}
      <section className="flex flex-col gap-3 rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) p-4 shadow-(--card-shadow)">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line-subtle pb-3">
          <div className="flex items-start gap-2">
            <Compass aria-hidden className="mt-0.5 size-4 shrink-0 text-fg-tertiary" />
            <div>
              <h3 className="text-sm font-medium text-fg">{t("alertDelivery.preview.title")}</h3>
              <p className="text-xs text-fg-tertiary">{t("alertDelivery.preview.desc")}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={previewMut.isPending}
            onClick={() => void runPreview()}
          >
            <Play aria-hidden className="size-3.5" />
            {t("alertDelivery.preview.run")}
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-4 narrow:grid-cols-2">
          <div className="flex flex-col gap-2">
            {previewLabels.map((pair, idx) => (
              <div key={idx} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] items-center gap-1.5">
                <input
                  type="text"
                  value={pair.key}
                  placeholder="label"
                  onChange={(e) =>
                    updatePreviewLabels((prev) => prev.map((p, i) => (i === idx ? { ...p, key: e.target.value } : p)))
                  }
                  className="h-8 rounded-md border border-line bg-page px-2.5 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
                <input
                  type="text"
                  value={pair.value}
                  placeholder="value"
                  onChange={(e) =>
                    updatePreviewLabels((prev) => prev.map((p, i) => (i === idx ? { ...p, value: e.target.value } : p)))
                  }
                  className="h-8 rounded-md border border-line bg-page px-2.5 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={t("matcher.remove")}
                  onClick={() => updatePreviewLabels((prev) => prev.filter((_, i) => i !== idx))}
                  className="grid size-8 place-items-center rounded-md text-fg-tertiary hover:bg-hover hover:text-state-danger"
                >
                  <Trash2 aria-hidden className="size-3.5" />
                </button>
              </div>
            ))}
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => updatePreviewLabels((prev) => [...prev, { key: "", value: "" }])}
              >
                <Plus aria-hidden className="size-3.5" />
                {t("alertDelivery.preview.addLabel")}
              </Button>
              <input
                type="text"
                value={previewFp}
                placeholder={t("alertDelivery.preview.fingerprint")}
                onChange={(e) => {
                  setPreviewFp(e.target.value);
                  setPreviewResult(null);
                }}
                className="h-8 min-w-0 flex-1 rounded-md border border-line bg-page px-2.5 font-mono text-xs text-fg placeholder:text-fg-tertiary focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-line-subtle pt-3 narrow:border-t-0 narrow:border-l narrow:pt-0 narrow:pl-4">
            {!previewResult ? (
              <p className="text-xs text-fg-tertiary">{t("alertDelivery.preview.desc")}</p>
            ) : previewResult.matched_route_ids.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-fg-secondary">
                <Badge tone="neutral">{t("alertDelivery.preview.noMatchBadge")}</Badge>
                <span>{t("alertDelivery.preview.noMatch")}</span>
              </div>
            ) : (
              <div className="flex flex-col gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  {previewResult.silenced ? (
                    <Badge tone="warning" dot>
                      {t("alertDelivery.preview.silenced", { id: previewResult.silence_id ?? "" })}
                    </Badge>
                  ) : null}
                  {previewResult.inhibited ? (
                    <Badge tone="warning" dot>
                      {t("alertDelivery.preview.inhibited", { id: previewResult.inhibit_rule_id ?? "" })}
                    </Badge>
                  ) : null}
                  {!previewResult.silenced && !previewResult.inhibited ? (
                    <Badge tone="success" dot>
                      {t("alertDelivery.preview.active")}
                    </Badge>
                  ) : null}
                </div>
                <div>
                  <span className="text-fg-tertiary">{t("alertDelivery.preview.matchedRoutes")}: </span>
                  <span className="font-medium text-fg">
                    {previewResult.matched_route_ids.map((id) => routeById.get(id)?.name ?? id).join(" → ")}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-fg-tertiary">{t("alertDelivery.preview.targetChannels")}: </span>
                  {previewResult.channel_ids.map((id) => (
                    <Badge key={id} tone="accent">
                      {channelById.get(id)?.name ?? id}
                    </Badge>
                  ))}
                </div>
                <div>
                  <span className="text-fg-tertiary">{t("alertDelivery.preview.groupKey")}: </span>
                  <span className="font-mono text-fg">{previewResult.group_key}</span>
                </div>
                {previewResult.escalate_after_sec && previewResult.escalate_channel_ids?.length ? (
                  <p className="text-fg-secondary">
                    {t("alertDelivery.preview.escalation", {
                      sec: previewResult.escalate_after_sec,
                      channels: previewResult.escalate_channel_ids.map((id) => channelById.get(id)?.name ?? id).join(", "),
                    })}
                  </p>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 创建 / 编辑路由弹窗 */}
      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) closeModal();
        }}
      >
        <DialogContent
          title={editing?.mode === "edit" ? t("alertDelivery.routes.edit") : t("alertDelivery.routes.create")}
          width="lg"
          footer={
            <FormDialogFooter
              onCancel={closeModal}
              onSave={() => void submitRoute()}
              saveDisabled={createMut.isPending || updateMut.isPending}
            />
          }
        >
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-3 narrow:grid-cols-3">
              <label className="flex flex-col gap-1 narrow:col-span-2">
                <span className="type-label text-fg">{t("alertDelivery.routes.field.name")}</span>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  aria-invalid={(submitAttempted || draft.name.length > 0) && nameErr ? true : undefined}
                  className="h-9 rounded-md border border-line bg-page px-3 text-xs text-fg focus:border-accent focus:outline-none"
                />
                {(submitAttempted || draft.name.length > 0) && nameErr ? (
                  <span role="alert" className="text-2xs text-state-danger">
                    {nameErr === "control" ? t("alertDelivery.err.nameControl") : t("alertDelivery.err.nameLength")}
                  </span>
                ) : null}
              </label>
              <label className="flex flex-col gap-1">
                <span className="type-label text-fg">{t("alertDelivery.routes.field.priority")}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={draft.priorityText}
                  onChange={(e) => setDraft({ ...draft, priorityText: e.target.value })}
                  aria-invalid={priorityInvalid ? true : undefined}
                  className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
                {priorityInvalid ? (
                  <span role="alert" className="text-2xs text-state-danger">
                    {t("alertDelivery.err.intRequired")}
                  </span>
                ) : null}
              </label>
            </div>

            <div className="flex flex-col gap-2">
              <Switch
                label={t("alertDelivery.routes.field.enabled")}
                checked={draft.enabled}
                onCheckedChange={(checked) => setDraft({ ...draft, enabled: checked })}
              />
              <Switch
                label={t("alertDelivery.routes.field.continueChain")}
                checked={draft.continueChain}
                onCheckedChange={(checked) => setDraft({ ...draft, continueChain: checked })}
              />
            </div>

            <div className="border-t border-line-subtle pt-3">
              <MatcherEditor
                label={t("alertDelivery.routes.field.matchers")}
                value={draft.matchers}
                onChange={(matchers) => setDraft({ ...draft, matchers })}
                allowEmpty
              />
            </div>

            <div className="border-t border-line-subtle pt-3">
              <ChannelChipPicker
                label={t("alertDelivery.routes.field.channels")}
                channels={channels}
                selectedIds={draft.channelIds}
                onToggle={(id) => setDraft({ ...draft, channelIds: toggleId(draft.channelIds, id) })}
                emptyHint={t("alertDelivery.routes.noChannelsHint")}
                error={submitAttempted && channelsMissing ? t("alertDelivery.err.minOneChannel") : undefined}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-line-subtle pt-3 narrow:grid-cols-3">
              <label className="flex flex-col gap-1">
                <span className="type-label text-fg">{t("alertDelivery.routes.field.groupBy")}</span>
                <input
                  type="text"
                  value={draft.groupByText}
                  placeholder="topic, node_id"
                  onChange={(e) => setDraft({ ...draft, groupByText: e.target.value })}
                  className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="type-label text-fg">{t("alertDelivery.routes.field.groupWait")}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={draft.groupWaitText}
                  onChange={(e) => setDraft({ ...draft, groupWaitText: e.target.value })}
                  aria-invalid={groupWaitInvalid ? true : undefined}
                  className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
                {groupWaitInvalid ? (
                  <span role="alert" className="text-2xs text-state-danger">
                    {t("alertDelivery.err.intRange", { min: 0, max: MAX_GROUP_WAIT_SEC })}
                  </span>
                ) : null}
              </label>
              <label className="flex flex-col gap-1">
                <span className="type-label text-fg">{t("alertDelivery.routes.field.repeatInterval")}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={draft.repeatIntervalText}
                  onChange={(e) => setDraft({ ...draft, repeatIntervalText: e.target.value })}
                  aria-invalid={repeatIntervalInvalid ? true : undefined}
                  className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
                {repeatIntervalInvalid ? (
                  <span role="alert" className="text-2xs text-state-danger">
                    {t("alertDelivery.err.intRange", { min: 0, max: MAX_REPEAT_OR_ESCALATE_SEC })}
                  </span>
                ) : null}
              </label>
            </div>

            <div className="flex flex-col gap-2 border-t border-line-subtle pt-3">
              <label className="flex flex-col gap-1">
                <span className="type-label text-fg">{t("alertDelivery.routes.field.escalateAfter")}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={draft.escalateAfterText}
                  onChange={(e) => setDraft({ ...draft, escalateAfterText: e.target.value })}
                  aria-invalid={escalateAfterInvalid ? true : undefined}
                  className="h-9 max-w-52 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
                {escalateAfterInvalid ? (
                  <span role="alert" className="text-2xs text-state-danger">
                    {t("alertDelivery.err.intRange", { min: 0, max: MAX_REPEAT_OR_ESCALATE_SEC })}
                  </span>
                ) : null}
              </label>
              {escalateAfterVal !== null && escalateAfterVal > 0 ? (
                <ChannelChipPicker
                  label={t("alertDelivery.routes.field.escalateChannels")}
                  channels={channels}
                  selectedIds={draft.escalateChannelIds}
                  onToggle={(id) =>
                    setDraft({ ...draft, escalateChannelIds: toggleId(draft.escalateChannelIds, id) })
                  }
                  emptyHint={t("alertDelivery.routes.noChannelsHint")}
                  error={
                    escalateChannelsMissing ? t("alertDelivery.err.escalateChannelsRequired") : undefined
                  }
                />
              ) : null}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
