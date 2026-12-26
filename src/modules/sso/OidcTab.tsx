import { useId, useRef, useState } from "react";
import { useFormDraft } from "../../runtime/form";
import { Check, Copy, Key, Plus } from "lucide-react";
import { useAppClient, queryKeys, useActionMutation, useDomainQuery } from "../../api";
import { useI18n } from "../../i18n/i18n-context";
import { TableSkeleton } from "../../components/base/Skeleton";
import { StatBand } from "../../components/composite/StatBand";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { InlineExpand } from "../../components/base/InlineExpand";
import { Select } from "../../components/base/Select";
import { Switch } from "../../components/base/Switch";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../domain-ui/composite/ActionButton";
import { EmptyState } from "../../components/composite/EmptyState";
import { ErrorCallout } from "../../domain-ui/composite/ErrorCallout";
import type { OIDCClientCreated } from "../../contract/contract";

import { OidcSigningKeysCard } from "./OidcSigningKeysCard";

interface CreateClientDraft {
  clientId: string;
  signAlg: string;
  redirectUris: string;
  isPublic: boolean;
  note: string;
}

const EMPTY_CREATE_CLIENT: CreateClientDraft = { clientId: "", signAlg: "EdDSA", redirectUris: "", isPublic: false, note: "" };

export function SsoOidcTab() {
  const { t } = useI18n();
  const client = useAppClient();
  const createClient = useActionMutation({
    mutationFn: (uris: string[]) =>
      client.call("sso.oidc.client.create", {
        id: clientId.trim(),
        sign_alg: signAlg,
        public: isPublic,
        ...(uris.length ? { redirect_uris: uris } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      }),
    success: () => t("sso.oidc.created"),
    invalidate: [queryKeys.hub.sso.oidcClients],
    onSuccess: (res) => {
      setCreatedSecret(res);
      // 保留签名算法与 Public 开关作为新基线，同时清零脏态以便直接收起
      createForm.reset({ clientId: "", signAlg, redirectUris: "", isPublic, note: "" });
      setCreateOpen(false);
    },
  });
  const deleteClient = useActionMutation({
    mutationFn: (id: string) => client.call("sso.oidc.client.delete", { name: id }),
    success: () => t("sso.oidc.deleted"),
    invalidate: [queryKeys.hub.sso.oidcClients],
  });
  const rotateOidcKey = useActionMutation({
    mutationFn: (alg: string) => client.call("sso.oidc.key.rotate", { alg }),
    success: (_res, alg) => t("sso.oidc.rotated", { alg }),
    invalidate: [queryKeys.hub.sso.oidcKeys],
  });

  const { data: clients = [], isLoading, error, refetch } = useDomainQuery(queryKeys.hub.sso.oidcClients, (signal) => client.call("sso.oidc.client.list", undefined, { signal }));

  const { data: keys = [] } = useDomainQuery(queryKeys.hub.sso.oidcKeys, (signal) => client.call("sso.oidc.key.list", {}, { signal }));

  const [createOpen, setCreateOpen] = useState(false);
  const createTriggerRef = useRef<HTMLButtonElement>(null);
  const createPanelId = useId();
  // 新建 OIDC 客户端表单草稿
  const createForm = useFormDraft(EMPTY_CREATE_CLIENT);
  const { clientId, signAlg, redirectUris, isPublic, note } = createForm.draft;
  const [createdSecret, setCreatedSecret] = useState<OIDCClientCreated | null>(null);
  const [copied, setCopied] = useState(false);

  const discoveryUrl = `${globalThis.location?.origin ?? ""}/sso/oidc/.well-known/openid-configuration`;

  const handleCreate = async () => {
    const uris = redirectUris
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    await createClient.run(uris);
  };

  const activeKeys = keys.filter((k) => k.current).length;
  const oidcStats = [
    { key: "clients", label: t("sso.oidc.clientsTitle"), value: clients.length, tone: "text-fg" },
    { key: "public", label: t("sso.oidc.publicClient"), value: clients.filter((c) => c.public).length, tone: "text-state-info" },
    { key: "keys", label: t("sso.oidc.keysTitle"), value: keys.length, tone: "text-accent-fg" },
    { key: "activeKeys", label: t("common.current"), value: activeKeys, tone: activeKeys > 0 ? "text-state-success" : "text-state-warning" },
  ];

  return (
    <div className="flex flex-col gap-5">
      <StatBand label={t("sso.tab.oidc")} stats={oidcStats} panelTone="glass" className="hairline-top rounded-xl shadow-floating" />
      <div className="grid grid-cols-1 gap-5 inspector:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-5">
          <InlineExpand
            id={createPanelId}
            open={createOpen}
            onOpenChange={(next) => {
              setCreateOpen(next);
              if (!next) createForm.reset();
            }}
            dirty={createForm.dirty}
            returnFocusRef={createTriggerRef}
            icon={<Key aria-hidden className="size-4" />}
            title={t("sso.oidc.createClient")}
            description={t("sso.oidc.createClientHint")}
            footer={
              <div className="flex w-full flex-wrap items-center justify-between gap-3">
                <Switch label={t("sso.oidc.publicClient")} checked={isPublic} onCheckedChange={(v) => createForm.setField("isPublic", v)} />
                <div className="flex items-center gap-2">
                  <ActionButton
                    op="sso.oidc.client.create"
                    variant="primary"
                    blocked={!clientId.trim() ? t("sso.oidc.clientRequired") : undefined}
                    onRun={() => void handleCreate()}
                  >
                    {t("action.create")}
                  </ActionButton>
                </div>
              </div>
            }
          >
            <div className="grid grid-cols-1 gap-3 narrow:grid-cols-2">
              <TextField label="Client ID" value={clientId} onChange={(e) => createForm.setField("clientId", e.target.value)} placeholder="grafana" />
              <Select
                label={t("sso.oidc.signAlg")}
                value={signAlg}
                onValueChange={(v) => createForm.setField("signAlg", v)}
                options={[
                  { value: "EdDSA", label: "EdDSA" },
                  { value: "ES256", label: "ES256" },
                  { value: "RS256", label: "RS256" },
                ]}
              />
              <TextField
                label={t("sso.oidc.redirectUris")}
                value={redirectUris}
                onChange={(e) => createForm.setField("redirectUris", e.target.value)}
                placeholder="https://app.example.com/callback"
              />
              <TextField label={t("common.note")} value={note} onChange={(e) => createForm.setField("note", e.target.value)} />
            </div>
          </InlineExpand>
          <Card className="hairline-top">
            <CardHeader title={t("sso.oidc.discoveryTitle")} description={t("sso.oidc.discoveryDesc")} />
        <CardBody className="flex flex-wrap items-center justify-between gap-3">
          <code className="rounded-md bg-inset px-3 py-1.5 font-mono text-xs text-accent-fg">{discoveryUrl}</code>
          <Button
            size="sm"
            variant="secondary"
            icon={copied ? <Check aria-hidden className="size-3.5 text-state-success" /> : <Copy aria-hidden className="size-3.5" />}
            onClick={() => {
              void globalThis.navigator?.clipboard?.writeText(discoveryUrl);
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            }}
          >
            {copied ? t("action.copied") : t("action.copy")}
          </Button>
        </CardBody>
      </Card>

      {createdSecret?.secret ? (
        <Card className="border-accent/45 bg-accent-soft/20">
          <CardHeader title={t("sso.oidc.secretOnceTitle")} description={t("sso.oidc.secretOnceDesc")} />
          <CardBody className="flex flex-wrap items-center justify-between gap-3">
            <code className="break-all rounded-md bg-inset px-3 py-2 font-mono text-xs text-fg">{createdSecret.secret}</code>
            <Button size="sm" variant="primary" onClick={() => setCreatedSecret(null)}>
              {t("action.done")}
            </Button>
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader
          title={t("sso.oidc.clientsTitle")}
          actions={
            <Button
              ref={createTriggerRef}
              variant="primary"
              size="sm"
              aria-expanded={createOpen}
              aria-controls={createPanelId}
              icon={<Plus aria-hidden className="size-3.5" />}
              onClick={() => setCreateOpen(true)}
            >
              {t("sso.oidc.createClient")}
            </Button>
          }
        />
        <CardBody>
          {error ? (
            <ErrorCallout error={error} onRetry={() => void refetch()} />
          ) : isLoading ? (
            <TableSkeleton rows={4} columns={4} label={t("state.loading")} />
          ) : clients.length === 0 ? (
            <EmptyState icon={<Key aria-hidden className="size-5" />} title={t("sso.oidc.empty")} description={t("sso.oidc.emptyDesc")} />
          ) : (
            <div className="flex flex-col divide-y divide-line-subtle">
              {clients.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-medium text-fg">{c.id}</span>
                      <Badge tone="neutral">{c.sign_alg}</Badge>
                      <Badge tone={c.public ? "info" : "neutral"}>{c.public ? "Public (PKCE)" : "Confidential"}</Badge>
                    </div>
                    {c.redirect_uris?.length ? <p className="mt-1 font-mono text-2xs text-fg-tertiary">{c.redirect_uris.join(" · ")}</p> : null}
                  </div>
                  <ActionButton
                    op="sso.oidc.client.delete"
                    variant="danger"
                    question={t("sso.oidc.confirmDelete", { id: c.id })}
                    onRun={() =>
                      void deleteClient.run(c.id)
                    }
                  >
                    {t("action.delete")}
                  </ActionButton>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

        </div>
        <aside className="flex min-w-0 flex-col gap-5">
      <OidcSigningKeysCard
        keys={keys}
        onRotate={(alg) =>
          void rotateOidcKey.run(alg)
        }
      />

        </aside>
      </div>
    </div>
  );
}
