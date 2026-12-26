import { useState } from "react";
import { Pencil, Plus, Send, Trash2 } from "lucide-react";
import type { NotifyChannelInfo, NotifyChannelTestResult } from "../../contract/contract";
import { useI18n } from "../../i18n/i18n-context";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { CHANNEL_KINDS, channelKindTone, isChannelKind, type ChannelKind } from "../../primitive/status";
import { Skeleton } from "../../components/base/Skeleton";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { ConfirmButton } from "../../components/base/ConfirmButton";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Switch } from "../../components/base/Switch";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { EmptyState } from "../../components/composite/EmptyState";
import { Time } from "../../domain-ui/composite/Time";
import { WriteOnlySecretField } from "../../domain-ui/composite/WriteOnlySecretField";
import { FormDialogFooter } from "./FormPrimitives";
import {
  channelInfoToDraft,
  channelTargetSummary,
  draftToCreateParams,
  draftToUpdateParams,
  emptyChannelDraft,
  hasChannelValidationErrors,
  validateChannelDraft,
  type ChannelDraft,
  type HeaderParseError,
  SMTP_TLS_MODES,
} from "./model";
import {
  useChannelsQuery,
  useCreateChannelMutation,
  useDeleteChannelMutation,
  useTestChannelMutation,
  useUpdateChannelMutation,
} from "./query";
import { includesLiteral } from "../../primitive/includes-literal";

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
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [testResults, setTestResults] = useState<Record<string, NotifyChannelTestResult>>({});
  const [testingId, setTestingId] = useState<string | null>(null);

  const closeModal = () => {
    setEditing(null);
    setDraft(emptyChannelDraft("webhook"));
    setSubmitAttempted(false);
  };

  const openCreate = () => {
    setDraft(emptyChannelDraft("webhook"));
    setSubmitAttempted(false);
    setEditing({ mode: "create" });
  };

  const openEdit = (info: NotifyChannelInfo) => {
    setDraft(channelInfoToDraft(info));
    setSubmitAttempted(false);
    setEditing({ mode: "edit", info });
  };

  const isEdit = editing?.mode === "edit";
  const hasExistingSecret = isEdit ? editing.info.has_secret : false;
  const secretFieldKey = `${isEdit ? editing.info.id : "new"}:${draft.kind}`;
  const errors = validateChannelDraft(draft, isEdit ? "edit" : "create");

  const headerErrorMessage = (err: HeaderParseError | undefined): string | undefined => {
    if (!err) return undefined;
    switch (err.code) {
      case "missing_colon":
        return t("alertDelivery.err.headersMissingColon", { line: err.line });
      case "invalid_name":
        return t("alertDelivery.err.headersInvalidName", { line: err.line });
      case "invalid_value":
        return t("alertDelivery.err.headersInvalidValue", { line: err.line });
      case "too_many":
        return t("alertDelivery.err.headersTooMany");
    }
  };

  const submitForm = async () => {
    if (!editing) return;
    setSubmitAttempted(true);
    if (hasChannelValidationErrors(errors)) return;
    const ok =
      editing.mode === "create"
        ? await createMut.run(draftToCreateParams(draft))
        : await updateMut.run(draftToUpdateParams(editing.info.id, draft));
    if (ok) closeModal();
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
      cell: (row) => <Time ts={unixSeconds(row.updated_at)} now={now} />,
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
              <Button type="button" variant="ghost" size="sm" aria-label={t("alertDelivery.channels.edit")} onClick={() => openEdit(row)}>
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

  const showError = (hasVal: boolean) => submitAttempted || hasVal;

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

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) closeModal();
        }}
      >
        <DialogContent
          title={isEdit ? t("alertDelivery.channels.edit") : t("alertDelivery.channels.create")}
          width="lg"
          footer={
            <FormDialogFooter
              onCancel={closeModal}
              onSave={() => void submitForm()}
              saveDisabled={createMut.isPending || updateMut.isPending}
            />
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
                  aria-invalid={showError(draft.name.length > 0) && errors.name ? true : undefined}
                  className="h-9 rounded-md border border-line bg-page px-3 text-xs text-fg focus:border-accent focus:outline-none"
                />
                {showError(draft.name.length > 0) && errors.name ? (
                  <span role="alert" className="text-2xs text-state-danger">
                    {errors.name === "control" ? t("alertDelivery.err.nameControl") : t("alertDelivery.err.nameLength")}
                  </span>
                ) : null}
              </label>

              <label className="flex flex-col gap-1">
                <span className="type-label text-fg">{t("alertDelivery.channels.field.kind")}</span>
                <select
                  disabled={isEdit}
                  value={draft.kind}
                  onChange={(e) => {
                    if (includesLiteral(CHANNEL_KINDS, e.target.value)) {
                      setDraft(emptyChannelDraft(e.target.value, draft.name, draft.enabled));
                      setSubmitAttempted(false);
                    }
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
                    aria-invalid={showError(draft.config.url.length > 0) && errors.webhookUrl ? true : undefined}
                    className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                  />
                  {showError(draft.config.url.length > 0) && errors.webhookUrl ? (
                    <span role="alert" className="text-2xs text-state-danger">
                      {errors.webhookUrl === "userinfo"
                        ? t("alertDelivery.err.urlUserinfo")
                        : errors.webhookUrl === "invalid_host"
                          ? t("alertDelivery.err.urlHost")
                          : t("alertDelivery.err.httpsUrlRequired")}
                    </span>
                  ) : null}
                </label>
                <label className="flex flex-col gap-1">
                  <span className="type-label text-fg">{t("alertDelivery.channels.field.webhookHeaders")}</span>
                  <textarea
                    rows={2}
                    value={draft.config.headersText}
                    onChange={(e) => setDraft({ ...draft, config: { ...draft.config, headersText: e.target.value } })}
                    aria-invalid={errors.webhookHeaders ? true : undefined}
                    className="rounded-md border border-line bg-page p-2.5 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                  />
                  {errors.webhookHeaders ? (
                    <span role="alert" className="text-2xs text-state-danger">
                      {headerErrorMessage(errors.webhookHeaders)}
                    </span>
                  ) : null}
                </label>
                <label className="flex flex-col gap-1">
                  <span className="type-label text-fg">{t("alertDelivery.channels.field.webhookTemplate")}</span>
                  <textarea
                    rows={2}
                    value={draft.config.payloadTemplate}
                    onChange={(e) => setDraft({ ...draft, config: { ...draft.config, payloadTemplate: e.target.value } })}
                    aria-invalid={errors.webhookTemplate ? true : undefined}
                    className="rounded-md border border-line bg-page p-2.5 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                  />
                  {errors.webhookTemplate ? (
                    <span role="alert" className="text-2xs text-state-danger">
                      {t("alertDelivery.err.templateTooLarge")}
                    </span>
                  ) : null}
                </label>
                <WriteOnlySecretField
                  key={secretFieldKey}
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
                  key={secretFieldKey}
                  hasSecret={hasExistingSecret}
                  required={!isEdit}
                  value={draft.secret.webhookUrl}
                  onChange={(v) => setDraft({ ...draft, secret: { webhookUrl: v } })}
                  label={t("alertDelivery.channels.field.slackWebhook")}
                  placeholder="https://hooks.slack.com/services/..."
                  error={
                    showError(draft.secret.webhookUrl.length > 0) && errors.slackWebhook
                      ? errors.slackWebhook === "required"
                        ? t("alertDelivery.err.slackWebhookRequired")
                        : t("alertDelivery.err.httpsUrlRequired")
                      : undefined
                  }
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
                    aria-invalid={showError(draft.config.chatId.length > 0) && errors.telegramChatId ? true : undefined}
                    className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                  />
                  {showError(draft.config.chatId.length > 0) && errors.telegramChatId ? (
                    <span role="alert" className="text-2xs text-state-danger">
                      {errors.telegramChatId === "invalid"
                        ? t("alertDelivery.err.telegramChatIdInvalid")
                        : t("alertDelivery.err.telegramChatIdRequired")}
                    </span>
                  ) : null}
                </label>
                <WriteOnlySecretField
                  key={secretFieldKey}
                  hasSecret={hasExistingSecret}
                  required={!isEdit}
                  value={draft.secret.botToken}
                  onChange={(v) => setDraft({ ...draft, secret: { botToken: v } })}
                  label={t("alertDelivery.channels.field.telegramToken")}
                  error={
                    showError(draft.secret.botToken.length > 0) && errors.telegramToken
                      ? errors.telegramToken === "required"
                        ? t("alertDelivery.err.telegramTokenRequired")
                        : t("alertDelivery.err.telegramTokenInvalid")
                      : undefined
                  }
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
                      aria-invalid={showError(draft.config.host.length > 0) && errors.smtpHost ? true : undefined}
                      className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                    />
                    {showError(draft.config.host.length > 0) && errors.smtpHost ? (
                      <span role="alert" className="text-2xs text-state-danger">
                        {errors.smtpHost === "invalid"
                          ? t("alertDelivery.err.smtpHostInvalid")
                          : t("alertDelivery.err.smtpHostRequired")}
                      </span>
                    ) : null}
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="type-label text-fg">{t("alertDelivery.channels.field.smtpPort")}</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={draft.config.portText}
                      onChange={(e) => setDraft({ ...draft, config: { ...draft.config, portText: e.target.value } })}
                      aria-invalid={errors.smtpPort ? true : undefined}
                      className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                    />
                    {errors.smtpPort ? (
                      <span role="alert" className="text-2xs text-state-danger">
                        {t("alertDelivery.err.smtpPortRange")}
                      </span>
                    ) : null}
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
                      aria-invalid={showError(draft.config.from.length > 0) && errors.smtpFrom ? true : undefined}
                      className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                    />
                    {showError(draft.config.from.length > 0) && errors.smtpFrom ? (
                      <span role="alert" className="text-2xs text-state-danger">
                        {t("alertDelivery.err.smtpFromInvalid")}
                      </span>
                    ) : null}
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="type-label text-fg">{t("alertDelivery.channels.field.smtpTls")}</span>
                    <select
                      value={draft.config.tlsMode}
                      onChange={(e) => { if (includesLiteral(SMTP_TLS_MODES, e.target.value)) setDraft({ ...draft, config: { ...draft.config, tlsMode: e.target.value } }); }}
                      aria-invalid={errors.smtpTlsMode ? true : undefined}
                      className="h-9 rounded-md border border-line bg-page px-3 text-xs text-fg focus:border-accent focus:outline-none"
                    >
                      <option value="starttls">{t("alertDelivery.channels.tls.starttls")}</option>
                      <option value="smtps">{t("alertDelivery.channels.tls.smtps")}</option>
                      <option value="plain_local_only">{t("alertDelivery.channels.tls.plain_local_only")}</option>
                    </select>
                    {errors.smtpTlsMode ? (
                      <span role="alert" className="text-2xs text-state-danger">
                        {t("alertDelivery.err.smtpPlainLoopback")}
                      </span>
                    ) : null}
                  </label>
                </div>
                <label className="flex flex-col gap-1">
                  <span className="type-label text-fg">{t("alertDelivery.channels.field.smtpTo")}</span>
                  <input
                    type="text"
                    value={draft.config.toText}
                    placeholder="oncall@example.com, ops@example.com"
                    onChange={(e) => setDraft({ ...draft, config: { ...draft.config, toText: e.target.value } })}
                    aria-invalid={showError(draft.config.toText.length > 0) && errors.smtpTo ? true : undefined}
                    className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                  />
                  {showError(draft.config.toText.length > 0) && errors.smtpTo ? (
                    <span role="alert" className="text-2xs text-state-danger">
                      {errors.smtpTo === "count" ? t("alertDelivery.err.smtpToCount") : t("alertDelivery.err.smtpToInvalid")}
                    </span>
                  ) : null}
                </label>
                <label className="flex flex-col gap-1">
                  <span className="type-label text-fg">{t("alertDelivery.channels.field.smtpUsername")}</span>
                  <input
                    type="text"
                    value={draft.config.username}
                    onChange={(e) => setDraft({ ...draft, config: { ...draft.config, username: e.target.value } })}
                    aria-invalid={errors.smtpUsername ? true : undefined}
                    className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                  />
                  {errors.smtpUsername ? (
                    <span role="alert" className="text-2xs text-state-danger">
                      {t("alertDelivery.err.smtpUsernameInvalid")}
                    </span>
                  ) : null}
                </label>
                <WriteOnlySecretField
                  key={secretFieldKey}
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
