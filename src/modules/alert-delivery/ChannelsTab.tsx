import { useState } from "react";
import { Pencil, Plus, Send, Trash2 } from "lucide-react";
import type { NotifyChannelInfo, NotifyChannelTestResult } from "../../contract/contract";
import { useI18n } from "../../i18n/i18n-context";
import { useNow } from "../../primitive/time";
import { CHANNEL_KINDS, channelKindTone, isChannelKind, type ChannelKind } from "../../primitive/status";
import { Skeleton } from "../../primitive/loading";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { ConfirmButton } from "../../components/base/ConfirmButton";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Switch } from "../../components/base/Switch";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { EmptyState } from "../../components/composite/EmptyState";
import { Time } from "../../components/composite/Time";
import { WriteOnlySecretField } from "../../components/composite/WriteOnlySecretField";
import {
  channelInfoToDraft,
  channelTargetSummary,
  draftToCreateParams,
  draftToUpdateParams,
  emptyChannelDraft,
  type ChannelDraft,
  type SmtpTlsMode,
} from "./model";
import {
  useChannelsQuery,
  useCreateChannelMutation,
  useDeleteChannelMutation,
  useTestChannelMutation,
  useUpdateChannelMutation,
} from "./query";

const KIND_LABEL_KEY = {
  webhook: "alertDelivery.channels.kind.webhook",
  slack: "alertDelivery.channels.kind.slack",
  telegram: "alertDelivery.channels.kind.telegram",
  smtp: "alertDelivery.channels.kind.smtp",
} as const satisfies Record<ChannelKind, Parameters<ReturnType<typeof useI18n>["t"]>[0]>;

export function ChannelsTab() {
  const { t } = useI18n();
  const now = useNow();

  const channelsQ = useChannelsQuery();
  const createMut = useCreateChannelMutation();
  const updateMut = useUpdateChannelMutation();
  const deleteMut = useDeleteChannelMutation();
  const testMut = useTestChannelMutation();

  const [editing, setEditing] = useState<{ mode: "create" } | { mode: "edit"; info: NotifyChannelInfo } | null>(null);
  const [draft, setDraft] = useState<ChannelDraft>(() => emptyChannelDraft("webhook"));
  const [testResults, setTestResults] = useState<Record<string, NotifyChannelTestResult>>({});
  const [testingId, setTestingId] = useState<string | null>(null);

  const openCreate = () => {
    setDraft(emptyChannelDraft("webhook"));
    setEditing({ mode: "create" });
  };

  const openEdit = (info: NotifyChannelInfo) => {
    setDraft(channelInfoToDraft(info));
    setEditing({ mode: "edit", info });
  };

  const submitForm = async () => {
    if (!editing || !draft.name.trim()) return;
    const ok =
      editing.mode === "create"
        ? await createMut.run(draftToCreateParams(draft))
        : await updateMut.run(draftToUpdateParams(editing.info.id, draft));
    if (ok) setEditing(null);
  };

  const runTest = async (id: string) => {
    setTestingId(id);
    try {
      const res = await testMut.runAsync(id);
      setTestResults((prev) => ({ ...prev, [id]: res }));
    } catch {
      // useActionMutation 已弹出错误提示
    } finally {
      setTestingId(null);
    }
  };

  const columns: Column<NotifyChannelInfo>[] = [
    {
      key: "name",
      header: t("alertDelivery.channels.col.name"),
      cell: (row) => <span className="font-medium text-fg">{row.name}</span>,
    },
    {
      key: "kind",
      header: t("alertDelivery.channels.col.kind"),
      cell: (row) => (
        <Badge tone={channelKindTone(row.kind)}>
          {isChannelKind(row.kind) ? t(KIND_LABEL_KEY[row.kind]) : row.kind}
        </Badge>
      ),
    },
    {
      key: "target",
      header: t("alertDelivery.channels.col.target"),
      cell: (row) => (
        <span className="block max-w-64 truncate font-mono text-xs text-fg-secondary" title={channelTargetSummary(row)}>
          {channelTargetSummary(row)}
        </span>
      ),
    },
    {
      key: "secret",
      header: t("alertDelivery.channels.col.secret"),
      cell: (row) => (
        <Badge tone={row.has_secret ? "success" : "neutral"} dot={row.has_secret}>
          {row.has_secret ? t("alertDelivery.channels.secretSet") : t("alertDelivery.channels.secretUnset")}
        </Badge>
      ),
    },
    {
      key: "enabled",
      header: t("alertDelivery.channels.col.enabled"),
      cell: (row) => (
        <Switch
          label=""
          checked={row.enabled}
          disabled={updateMut.isPending}
          onCheckedChange={(checked) => {
            void updateMut.run({ id: row.id, state: checked ? "enabled" : "disabled" });
          }}
        />
      ),
    },
    {
      key: "updated",
      header: t("alertDelivery.channels.col.updated"),
      cell: (row) => <Time ts={row.updated_at} now={now} />,
    },
    {
      key: "actions",
      header: t("alertDelivery.channels.col.actions"),
      cell: (row) => {
        const res = testResults[row.id];
        return (
          <div className="flex flex-col items-end gap-1">
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={testingId === row.id}
                onClick={() => void runTest(row.id)}
              >
                <Send aria-hidden className="size-3.5" />
                {t("alertDelivery.channels.test")}
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => openEdit(row)}>
                <Pencil aria-hidden className="size-3.5" />
              </Button>
              <ConfirmButton
                variant="ghost"
                size="sm"
                question={t("alertDelivery.channels.deleteConfirm", { name: row.name })}
                onConfirm={() => void deleteMut.run(row.id)}
              >
                <Trash2 aria-hidden className="size-3.5 text-state-danger" />
              </ConfirmButton>
            </div>
            {res ? (
              <span className={res.ok ? "text-2xs text-state-success" : "max-w-56 truncate text-2xs text-state-danger"} title={res.error}>
                {res.ok
                  ? t("alertDelivery.channels.testOk", { ms: res.latency_ms })
                  : t("alertDelivery.channels.testFail", { error: res.error ?? String(res.status_code ?? "") })}
              </span>
            ) : null}
          </div>
        );
      },
    },
  ];

  const isEdit = editing?.mode === "edit";
  const hasExistingSecret = isEdit ? editing.info.has_secret : false;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-end">
        <Button type="button" variant="primary" size="sm" onClick={openCreate}>
          <Plus aria-hidden className="size-3.5" />
          {t("alertDelivery.channels.create")}
        </Button>
      </div>

      {channelsQ.isPending ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : (
        <DataTable
          label={t("alertDelivery.channels.tableLabel")}
          columns={columns}
          rows={channelsQ.data ?? []}
          rowKey={(r) => r.id}
          empty={<EmptyState title={t("alertDelivery.channels.empty")} />}
        />
      )}

      <Dialog open={editing !== null} onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}>
        <DialogContent
          title={isEdit ? t("alertDelivery.channels.edit") : t("alertDelivery.channels.create")}
          width="lg"
          footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}
        >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={!draft.name.trim() || createMut.isPending || updateMut.isPending}
              onClick={() => void submitForm()}
            >
              {t("alertDelivery.save")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-3 narrow:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="type-label text-fg">{t("alertDelivery.channels.field.name")}</span>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="h-9 rounded-md border border-line bg-page px-3 text-xs text-fg focus:border-accent focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="type-label text-fg">{t("alertDelivery.channels.field.kind")}</span>
              <select
                disabled={isEdit}
                value={draft.kind}
                onChange={(e) => {
                  const k = e.target.value as ChannelKind;
                  setDraft(emptyChannelDraft(k, draft.name, draft.enabled));
                }}
                className="h-9 rounded-md border border-line bg-page px-3 text-xs text-fg focus:border-accent focus:outline-none disabled:opacity-60"
              >
                {CHANNEL_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(KIND_LABEL_KEY[k])}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <Switch
            label={t("alertDelivery.channels.field.enabled")}
            checked={draft.enabled}
            onCheckedChange={(checked) => setDraft({ ...draft, enabled: checked })}
          />

          {/* 按 Discriminated Union 严格拆分各渠道 config 与 write-only secret */}
          {draft.kind === "webhook" ? (
            <div className="flex flex-col gap-3 border-t border-line-subtle pt-3">
              <label className="flex flex-col gap-1">
                <span className="type-label text-fg">{t("alertDelivery.channels.field.webhookUrl")}</span>
                <input
                  type="url"
                  value={draft.config.url}
                  placeholder="https://hooks.example.com/alerts"
                  onChange={(e) => setDraft({ ...draft, config: { ...draft.config, url: e.target.value } })}
                  className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="type-label text-fg">{t("alertDelivery.channels.field.webhookHeaders")}</span>
                <textarea
                  rows={2}
                  value={draft.config.headersText}
                  onChange={(e) => setDraft({ ...draft, config: { ...draft.config, headersText: e.target.value } })}
                  className="rounded-md border border-line bg-page p-2.5 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="type-label text-fg">{t("alertDelivery.channels.field.webhookTemplate")}</span>
                <textarea
                  rows={2}
                  value={draft.config.payloadTemplate}
                  onChange={(e) => setDraft({ ...draft, config: { ...draft.config, payloadTemplate: e.target.value } })}
                  className="rounded-md border border-line bg-page p-2.5 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
              </label>
              <WriteOnlySecretField
                hasSecret={hasExistingSecret}
                value={draft.secret.signingSecret}
                onChange={(v) => setDraft({ ...draft, secret: { signingSecret: v } })}
                label={t("alertDelivery.channels.field.webhookSecret")}
              />
            </div>
          ) : null}

          {draft.kind === "slack" ? (
            <div className="flex flex-col gap-3 border-t border-line-subtle pt-3">
              <WriteOnlySecretField
                hasSecret={hasExistingSecret}
                required={!isEdit}
                value={draft.secret.webhookUrl}
                onChange={(v) => setDraft({ ...draft, secret: { webhookUrl: v } })}
                label={t("alertDelivery.channels.field.slackWebhook")}
                placeholder="https://hooks.slack.com/services/..."
              />
            </div>
          ) : null}

          {draft.kind === "telegram" ? (
            <div className="flex flex-col gap-3 border-t border-line-subtle pt-3">
              <label className="flex flex-col gap-1">
                <span className="type-label text-fg">{t("alertDelivery.channels.field.telegramChatId")}</span>
                <input
                  type="text"
                  value={draft.config.chatId}
                  placeholder="-1001234567890"
                  onChange={(e) => setDraft({ ...draft, config: { ...draft.config, chatId: e.target.value } })}
                  className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
              </label>
              <WriteOnlySecretField
                hasSecret={hasExistingSecret}
                required={!isEdit}
                value={draft.secret.botToken}
                onChange={(v) => setDraft({ ...draft, secret: { botToken: v } })}
                label={t("alertDelivery.channels.field.telegramToken")}
              />
            </div>
          ) : null}

          {draft.kind === "smtp" ? (
            <div className="flex flex-col gap-3 border-t border-line-subtle pt-3">
              <div className="grid grid-cols-1 gap-3 narrow:grid-cols-3">
                <label className="flex flex-col gap-1 narrow:col-span-2">
                  <span className="type-label text-fg">{t("alertDelivery.channels.field.smtpHost")}</span>
                  <input
                    type="text"
                    value={draft.config.host}
                    placeholder="smtp.example.com"
                    onChange={(e) => setDraft({ ...draft, config: { ...draft.config, host: e.target.value } })}
                    className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="type-label text-fg">{t("alertDelivery.channels.field.smtpPort")}</span>
                  <input
                    type="number"
                    min={1}
                    max={65535}
                    value={draft.config.port}
                    onChange={(e) => setDraft({ ...draft, config: { ...draft.config, port: Number(e.target.value) || 587 } })}
                    className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 gap-3 narrow:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="type-label text-fg">{t("alertDelivery.channels.field.smtpFrom")}</span>
                  <input
                    type="email"
                    value={draft.config.from}
                    placeholder="alerts@example.com"
                    onChange={(e) => setDraft({ ...draft, config: { ...draft.config, from: e.target.value } })}
                    className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="type-label text-fg">{t("alertDelivery.channels.field.smtpTls")}</span>
                  <select
                    value={draft.config.tlsMode}
                    onChange={(e) => setDraft({ ...draft, config: { ...draft.config, tlsMode: e.target.value as SmtpTlsMode } })}
                    className="h-9 rounded-md border border-line bg-page px-3 text-xs text-fg focus:border-accent focus:outline-none"
                  >
                    <option value="starttls">{t("alertDelivery.channels.tls.starttls")}</option>
                    <option value="smtps">{t("alertDelivery.channels.tls.smtps")}</option>
                    <option value="plain_local_only">{t("alertDelivery.channels.tls.plain_local_only")}</option>
                  </select>
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="type-label text-fg">{t("alertDelivery.channels.field.smtpTo")}</span>
                <input
                  type="text"
                  value={draft.config.toText}
                  placeholder="oncall@example.com, ops@example.com"
                  onChange={(e) => setDraft({ ...draft, config: { ...draft.config, toText: e.target.value } })}
                  className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="type-label text-fg">{t("alertDelivery.channels.field.smtpUsername")}</span>
                <input
                  type="text"
                  value={draft.config.username}
                  onChange={(e) => setDraft({ ...draft, config: { ...draft.config, username: e.target.value } })}
                  className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
              </label>
              <WriteOnlySecretField
                hasSecret={hasExistingSecret}
                value={draft.secret.password}
                onChange={(v) => setDraft({ ...draft, secret: { password: v } })}
                label={t("alertDelivery.channels.field.smtpPassword")}
              />
            </div>
          ) : null}

          <label className="flex flex-col gap-1 border-t border-line-subtle pt-3">
            <span className="type-label text-fg">{t("alertDelivery.channels.field.locale")}</span>
            <select
              value={draft.config.locale}
              onChange={(e) => setDraft({ ...draft, config: { ...draft.config, locale: e.target.value } } as ChannelDraft)}
              className="h-9 rounded-md border border-line bg-page px-3 text-xs text-fg focus:border-accent focus:outline-none"
            >
              <option value="">{t("alertDelivery.channels.field.localeDefault")}</option>
              <option value="zh-CN">简体中文 (zh-CN)</option>
              <option value="en">English (en)</option>
            </select>
          </label>
        </div>
      </DialogContent>
      </Dialog>
    </div>
  );
}
