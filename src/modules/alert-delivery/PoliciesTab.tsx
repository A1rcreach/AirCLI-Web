import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import type { NotifyInhibitInfo, NotifyMatcherSpec, NotifySilenceInfo } from "../../contract/contract";
import { useI18n } from "../../i18n/i18n-context";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { Skeleton } from "../../components/base/Skeleton";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { ConfirmButton } from "../../components/base/ConfirmButton";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Switch } from "../../components/base/Switch";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { EmptyState } from "../../components/composite/EmptyState";
import { MatcherEditor } from "../../domain-ui/composite/MatcherEditor";
import { validateMatchers } from "../../domain-ui/composite/matcher-validation";
import { Time } from "../../domain-ui/composite/Time";
import { FormDialogFooter } from "./FormPrimitives";
import { formatMatchersSummary, parseListItems, parseStrictInt, validateEntityName } from "./model";
import {
  useCreateInhibitMutation,
  useCreateSilenceMutation,
  useDeleteInhibitMutation,
  useDeleteSilenceMutation,
  useInhibitsQuery,
  useSilencesQuery,
  useUpdateInhibitMutation,
} from "./query";

function silenceStatus(s: NotifySilenceInfo, nowSec: number): "active" | "scheduled" | "expired" {
  if (nowSec >= s.ends_at) return "expired";
  if (nowSec < s.starts_at) return "scheduled";
  return "active";
}

export function PoliciesTab() {
  const { t } = useI18n();
  // useNow() 已返回 Unix 秒级时间戳，不可再除以 1000
  const nowSec = useNow();

  const silencesQ = useSilencesQuery();
  const inhibitsQ = useInhibitsQuery();
  const createSilenceMut = useCreateSilenceMutation();
  const deleteSilenceMut = useDeleteSilenceMutation();
  const createInhibitMut = useCreateInhibitMutation();
  const updateInhibitMut = useUpdateInhibitMutation();
  const deleteInhibitMut = useDeleteInhibitMutation();

  // Silence modal state
  const [silenceOpen, setSilenceOpen] = useState(false);
  const [silenceMatchers, setSilenceMatchers] = useState<readonly NotifyMatcherSpec[]>([
    { name: "node_id", op: "=", pattern: "" },
  ]);
  const [silenceMinutesText, setSilenceMinutesText] = useState("60");
  const [silenceComment, setSilenceComment] = useState("");
  const [silenceAttempted, setSilenceAttempted] = useState(false);

  // Inhibit modal state
  const [inhibitEdit, setInhibitEdit] = useState<{ mode: "create" } | { mode: "edit"; info: NotifyInhibitInfo } | null>(null);
  const [inhibitName, setInhibitName] = useState("");
  const [inhibitEnabled, setInhibitEnabled] = useState(true);
  const [sourceMatchers, setSourceMatchers] = useState<readonly NotifyMatcherSpec[]>([
    { name: "topic", op: "=", pattern: "node.offline" },
  ]);
  const [targetMatchers, setTargetMatchers] = useState<readonly NotifyMatcherSpec[]>([
    { name: "topic", op: "=~", pattern: "monitor\\..*" },
  ]);
  const [equalLabelsText, setEqualLabelsText] = useState("node_id");
  const [inhibitAttempted, setInhibitAttempted] = useState(false);

  const silenceMinutesVal = parseStrictInt(silenceMinutesText);
  const silenceDurationInvalid = silenceMinutesVal === null || silenceMinutesVal < 1;
  const silenceValid =
    silenceMatchers.length > 0 && validateMatchers(silenceMatchers).length === 0 && !silenceDurationInvalid;

  const inhibitNameErr = validateEntityName(inhibitName);
  const inhibitValid =
    !inhibitNameErr &&
    sourceMatchers.length > 0 &&
    targetMatchers.length > 0 &&
    validateMatchers(sourceMatchers).length === 0 &&
    validateMatchers(targetMatchers).length === 0;

  const closeSilenceModal = () => {
    setSilenceOpen(false);
    setSilenceAttempted(false);
  };

  const closeInhibitModal = () => {
    setInhibitEdit(null);
    setInhibitAttempted(false);
  };

  const submitSilence = async () => {
    setSilenceAttempted(true);
    if (!silenceValid || silenceMinutesVal === null) return;
    const startSec = Math.floor(Date.now() / 1000);
    const ok = await createSilenceMut.run({
      matchers: [...silenceMatchers],
      starts_at: startSec,
      ends_at: startSec + silenceMinutesVal * 60,
      ...(silenceComment.trim() ? { comment: silenceComment.trim() } : {}),
    });
    if (ok) {
      closeSilenceModal();
      setSilenceComment("");
      setSilenceMinutesText("60");
    }
  };

  const openCreateInhibit = () => {
    setInhibitName("");
    setInhibitEnabled(true);
    setSourceMatchers([{ name: "topic", op: "=", pattern: "node.offline" }]);
    setTargetMatchers([{ name: "topic", op: "=~", pattern: "monitor\\..*" }]);
    setEqualLabelsText("node_id");
    setInhibitAttempted(false);
    setInhibitEdit({ mode: "create" });
  };

  const openEditInhibit = (info: NotifyInhibitInfo) => {
    setInhibitName(info.name);
    setInhibitEnabled(info.enabled);
    setSourceMatchers(info.source_matchers);
    setTargetMatchers(info.target_matchers);
    setEqualLabelsText((info.equal_labels ?? []).join(", "));
    setInhibitAttempted(false);
    setInhibitEdit({ mode: "edit", info });
  };

  const submitInhibit = async () => {
    if (!inhibitEdit) return;
    setInhibitAttempted(true);
    if (!inhibitValid) return;
    const eq = parseListItems(equalLabelsText);
    const payload = {
      name: inhibitName.trim(),
      enabled: inhibitEnabled,
      source_matchers: [...sourceMatchers],
      target_matchers: [...targetMatchers],
      equal_labels: eq,
    };
    const ok =
      inhibitEdit.mode === "create"
        ? await createInhibitMut.run(payload)
        : await updateInhibitMut.run({ id: inhibitEdit.info.id, ...payload });
    if (ok) closeInhibitModal();
  };

  const silenceColumns: Column<NotifySilenceInfo>[] = [
    {
      key: "status",
      header: t("alertDelivery.silences.col.status"),
      cell: (row) => {
        const st = silenceStatus(row, nowSec);
        return (
          <Badge tone={st === "active" ? "warning" : st === "scheduled" ? "info" : "neutral"} dot={st === "active"}>
            {st === "active"
              ? t("alertDelivery.silences.status.active")
              : st === "scheduled"
                ? t("alertDelivery.silences.status.scheduled")
                : t("alertDelivery.silences.status.expired")}
          </Badge>
        );
      },
    },
    {
      key: "matchers",
      header: t("alertDelivery.silences.col.matchers"),
      cell: (row) => (
        <span className="block max-w-64 truncate font-mono text-2xs text-fg-secondary" title={formatMatchersSummary(row.matchers)}>
          {formatMatchersSummary(row.matchers)}
        </span>
      ),
    },
    {
      key: "window",
      header: t("alertDelivery.silences.col.window"),
      cell: (row) => (
        <span className="text-xs text-fg-secondary">
          <Time ts={unixSeconds(row.starts_at)} now={nowSec} /> → <Time ts={unixSeconds(row.ends_at)} now={nowSec} />
        </span>
      ),
    },
    {
      key: "comment",
      header: t("alertDelivery.silences.col.comment"),
      cell: (row) => <span className="text-xs text-fg-secondary">{row.comment || "—"}</span>,
    },
    {
      key: "actions",
      header: t("alertDelivery.silences.col.actions"),
      cell: (row) => (
        <div className="flex justify-end">
          <ConfirmButton
            variant="ghost"
            size="sm"
            question={t("alertDelivery.silences.deleteConfirm")}
            onConfirm={() => void deleteSilenceMut.run(row.id)}
          >
            <Trash2 aria-hidden className="size-3.5 text-state-danger" />
          </ConfirmButton>
        </div>
      ),
    },
  ];

  const inhibitColumns: Column<NotifyInhibitInfo>[] = [
    {
      key: "name",
      header: t("alertDelivery.inhibits.col.name"),
      cell: (row) => <span className="font-medium text-fg">{row.name}</span>,
    },
    {
      key: "source",
      header: t("alertDelivery.inhibits.col.source"),
      cell: (row) => (
        <span className="block max-w-52 truncate font-mono text-2xs text-fg-secondary" title={formatMatchersSummary(row.source_matchers)}>
          {formatMatchersSummary(row.source_matchers)}
        </span>
      ),
    },
    {
      key: "target",
      header: t("alertDelivery.inhibits.col.target"),
      cell: (row) => (
        <span className="block max-w-52 truncate font-mono text-2xs text-fg-secondary" title={formatMatchersSummary(row.target_matchers)}>
          {formatMatchersSummary(row.target_matchers)}
        </span>
      ),
    },
    {
      key: "equal",
      header: t("alertDelivery.inhibits.col.equal"),
      cell: (row) =>
        row.equal_labels?.length ? (
          <div className="flex flex-wrap gap-1">
            {row.equal_labels.map((lbl) => (
              <Badge key={lbl} tone="neutral" mono>
                {lbl}
              </Badge>
            ))}
          </div>
        ) : (
          <span className="text-fg-tertiary">—</span>
        ),
    },
    {
      key: "enabled",
      header: t("alertDelivery.inhibits.col.enabled"),
      cell: (row) => (
        <Switch
          label=""
          checked={row.enabled}
          disabled={updateInhibitMut.isPending}
          onCheckedChange={(checked) => void updateInhibitMut.run({ id: row.id, enabled: checked })}
        />
      ),
    },
    {
      key: "actions",
      header: t("alertDelivery.inhibits.col.actions"),
      cell: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Button type="button" variant="ghost" size="sm" aria-label={t("alertDelivery.inhibits.edit")} onClick={() => openEditInhibit(row)}>
            <Pencil aria-hidden className="size-3.5" />
          </Button>
          <ConfirmButton
            variant="ghost"
            size="sm"
            question={t("alertDelivery.inhibits.deleteConfirm", { name: row.name })}
            onConfirm={() => void deleteInhibitMut.run(row.id)}
          >
            <Trash2 aria-hidden className="size-3.5 text-state-danger" />
          </ConfirmButton>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* 静默窗口 */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-medium text-fg">{t("alertDelivery.silences.title")}</h2>
            <p className="text-xs text-fg-tertiary">{t("alertDelivery.silences.desc")}</p>
          </div>
          <Button type="button" variant="primary" size="sm" onClick={() => setSilenceOpen(true)}>
            <Plus aria-hidden className="size-3.5" />
            {t("alertDelivery.silences.create")}
          </Button>
        </div>
        {silencesQ.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : (
          <DataTable
            label={t("alertDelivery.silences.tableLabel")}
            columns={silenceColumns}
            rows={silencesQ.data ?? []}
            rowKey={(r) => r.id}
            rowTone={(r) => (silenceStatus(r, nowSec) === "expired" ? "muted" : undefined)}
            empty={<EmptyState title={t("alertDelivery.silences.empty")} />}
          />
        )}
      </section>

      {/* 抑制规则 */}
      <section className="flex flex-col gap-3 border-t border-line-subtle pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-medium text-fg">{t("alertDelivery.inhibits.title")}</h2>
            <p className="text-xs text-fg-tertiary">{t("alertDelivery.inhibits.desc")}</p>
          </div>
          <Button type="button" variant="primary" size="sm" onClick={openCreateInhibit}>
            <Plus aria-hidden className="size-3.5" />
            {t("alertDelivery.inhibits.create")}
          </Button>
        </div>
        {inhibitsQ.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : (
          <DataTable
            label={t("alertDelivery.inhibits.tableLabel")}
            columns={inhibitColumns}
            rows={inhibitsQ.data ?? []}
            rowKey={(r) => r.id}
            empty={<EmptyState title={t("alertDelivery.inhibits.empty")} />}
          />
        )}
      </section>

      {/* 新建静默弹窗 */}
      <Dialog
        open={silenceOpen}
        onOpenChange={(open) => {
          if (!open) closeSilenceModal();
        }}
      >
        <DialogContent
          title={t("alertDelivery.silences.create")}
          width="lg"
          footer={
            <FormDialogFooter
              onCancel={closeSilenceModal}
              onSave={() => void submitSilence()}
              saveDisabled={createSilenceMut.isPending}
            />
          }
        >
          <div className="flex flex-col gap-4">
            <MatcherEditor
              label={t("alertDelivery.silences.col.matchers")}
              value={silenceMatchers}
              onChange={setSilenceMatchers}
              allowEmpty={false}
            />
            <div className="grid grid-cols-1 gap-3 border-t border-line-subtle pt-3 narrow:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="type-label text-fg">{t("alertDelivery.silences.field.duration")}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={silenceMinutesText}
                  onChange={(e) => setSilenceMinutesText(e.target.value)}
                  aria-invalid={(silenceAttempted || silenceMinutesText.length > 0) && silenceDurationInvalid ? true : undefined}
                  className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
                {(silenceAttempted || silenceMinutesText.length > 0) && silenceDurationInvalid ? (
                  <span role="alert" className="text-2xs text-state-danger">
                    {t("alertDelivery.err.silenceDuration")}
                  </span>
                ) : null}
              </label>
              <label className="flex flex-col gap-1">
                <span className="type-label text-fg">{t("alertDelivery.silences.field.comment")}</span>
                <input
                  type="text"
                  value={silenceComment}
                  onChange={(e) => setSilenceComment(e.target.value)}
                  className="h-9 rounded-md border border-line bg-page px-3 text-xs text-fg focus:border-accent focus:outline-none"
                />
              </label>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* 新建 / 编辑抑制规则弹窗 */}
      <Dialog
        open={inhibitEdit !== null}
        onOpenChange={(open) => {
          if (!open) closeInhibitModal();
        }}
      >
        <DialogContent
          title={inhibitEdit?.mode === "edit" ? t("alertDelivery.inhibits.edit") : t("alertDelivery.inhibits.create")}
          width="lg"
          footer={
            <FormDialogFooter
              onCancel={closeInhibitModal}
              onSave={() => void submitInhibit()}
              saveDisabled={createInhibitMut.isPending || updateInhibitMut.isPending}
            />
          }
        >
          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-1">
              <span className="type-label text-fg">{t("alertDelivery.inhibits.field.name")}</span>
              <input
                type="text"
                value={inhibitName}
                onChange={(e) => setInhibitName(e.target.value)}
                aria-invalid={(inhibitAttempted || inhibitName.length > 0) && inhibitNameErr ? true : undefined}
                className="h-9 rounded-md border border-line bg-page px-3 text-xs text-fg focus:border-accent focus:outline-none"
              />
              {(inhibitAttempted || inhibitName.length > 0) && inhibitNameErr ? (
                <span role="alert" className="text-2xs text-state-danger">
                  {inhibitNameErr === "control" ? t("alertDelivery.err.nameControl") : t("alertDelivery.err.nameLength")}
                </span>
              ) : null}
            </label>
            <Switch
              label={t("alertDelivery.inhibits.field.enabled")}
              checked={inhibitEnabled}
              onCheckedChange={setInhibitEnabled}
            />
            <div className="border-t border-line-subtle pt-3">
              <MatcherEditor
                label={t("alertDelivery.inhibits.field.source")}
                value={sourceMatchers}
                onChange={setSourceMatchers}
                allowEmpty={false}
              />
            </div>
            <div className="border-t border-line-subtle pt-3">
              <MatcherEditor
                label={t("alertDelivery.inhibits.field.target")}
                value={targetMatchers}
                onChange={setTargetMatchers}
                allowEmpty={false}
              />
            </div>
            <label className="flex flex-col gap-1 border-t border-line-subtle pt-3">
              <span className="type-label text-fg">{t("alertDelivery.inhibits.field.equal")}</span>
              <input
                type="text"
                value={equalLabelsText}
                placeholder="node_id"
                onChange={(e) => setEqualLabelsText(e.target.value)}
                className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
              />
            </label>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
