import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Key, Plus, RefreshCw, Shield, Trash2, Users } from "lucide-react";
import { useAppClient, queryKeys } from "../../api";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Select } from "../../components/base/Select";
import { Switch } from "../../components/base/Switch";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../components/composite/ActionButton";
import { EmptyState } from "../../components/composite/EmptyState";
import { ErrorCallout } from "../../components/composite/ErrorCallout";
import { Time } from "../../components/composite/Time";
import { useNow } from "../../primitive/time";
import { useRunAction } from "../../components/composite/run-action";
import type { OIDCClientCreated, OIDCClientInfo, OIDCKeyInfo, SSOAccountInfo, SSOSessionInfo } from "../../contract/contract";

export type SsoTab = "accounts" | "sessions" | "oidc" | "tickets";

export function SsoPage({ tab = "accounts" }: { tab?: SsoTab }) {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<SsoTab>(tab);

  const tabs: { key: SsoTab; label: string }[] = [
    { key: "accounts", label: t("sso.tab.accounts") },
    { key: "sessions", label: t("sso.tab.sessions") },
    { key: "oidc", label: t("sso.tab.oidc") },
    { key: "tickets", label: t("sso.tab.tickets") },
  ];

  return (
    <PageScaffold title={t("nav.sso")} description={t("module.sso.desc")} eyebrow={t("nav.group.security")} regionLabel={t("nav.sso")}>
      <div className="mb-5 flex flex-col gap-4">
        <div className="flex items-start gap-2.5 rounded-lg border border-state-info/35 bg-state-info-soft/45 px-3.5 py-2.5 text-xs text-fg">
          <Shield aria-hidden className="mt-0.5 size-4 shrink-0 text-state-info" />
          <span>{t("sso.isolationNotice")}</span>
        </div>

        <div className="inline-flex w-fit rounded-lg border border-line-subtle bg-inset p-1">
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveTab(item.key)}
              className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                activeTab === item.key ? "bg-(--card-bg) font-medium text-fg shadow-(--card-shadow)" : "text-fg-tertiary hover:text-fg"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "accounts" ? <SsoAccountsTab /> : null}
      {activeTab === "sessions" ? <SsoSessionsTab /> : null}
      {activeTab === "oidc" ? <SsoOidcTab /> : null}
      {activeTab === "tickets" ? <SsoTicketsTab /> : null}
    </PageScaffold>
  );
}

function SsoAccountsTab() {
  const { t } = useI18n();
  const client = useAppClient();
  const qc = useQueryClient();
  const runAction = useRunAction();
  const now = useNow();

  const { data: accounts = [], isLoading, error, refetch } = useQuery<SSOAccountInfo[]>({
    queryKey: [...queryKeys.sso, "accounts"],
    queryFn: () => client.call("sso.account.list"),
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [groupsText, setGroupsText] = useState("");

  const [editUser, setEditUser] = useState<SSOAccountInfo | null>(null);
  const [editGroups, setEditGroups] = useState("");

  const handleCreate = async () => {
    const groups = groupsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const ok = await runAction(
      () =>
        client.call("sso.account.create", {
          username: username.trim(),
          password,
          ...(displayName.trim() ? { display_name: displayName.trim() } : {}),
          ...(email.trim() ? { email: email.trim() } : {}),
          ...(groups.length ? { groups } : {}),
        }),
      t("sso.account.created"),
    );
    if (ok) {
      setCreateOpen(false);
      setUsername("");
      setDisplayName("");
      setEmail("");
      setPassword("");
      setGroupsText("");
      void qc.invalidateQueries({ queryKey: [...queryKeys.sso, "accounts"] });
    }
  };

  const handleSaveGroups = async () => {
    if (!editUser) return;
    const groups = editGroups
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const ok = await runAction(
      () => client.call("sso.account.groups.set", { username: editUser.username, groups }),
      t("sso.account.groupsSaved"),
    );
    if (ok) {
      setEditUser(null);
      void qc.invalidateQueries({ queryKey: [...queryKeys.sso, "accounts"] });
    }
  };

  return (
    <Card>
      <CardHeader
        title={t("sso.tab.accounts")}
        description={t("sso.account.desc")}
        actions={
          <Button variant="primary" size="sm" icon={<Plus aria-hidden className="size-3.5" />} onClick={() => setCreateOpen(true)}>
            {t("sso.account.create")}
          </Button>
        }
      />
      <CardBody>
        {error ? (
          <ErrorCallout error={error} onRetry={() => void refetch()} />
        ) : isLoading ? (
          <div className="py-6 text-center text-sm text-fg-tertiary">{t("state.loading")}</div>
        ) : accounts.length === 0 ? (
          <EmptyState icon={<Users aria-hidden className="size-5" />} title={t("sso.account.empty")} description={t("sso.account.emptyDesc")} />
        ) : (
          <div className="flex flex-col divide-y divide-line-subtle">
            {accounts.map((acc) => (
              <div key={acc.username} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-medium text-fg">{acc.username}</span>
                    {acc.display_name ? <span className="text-xs text-fg-secondary">({acc.display_name})</span> : null}
                    {acc.disabled ? <Badge tone="danger">{t("sso.account.disabled")}</Badge> : null}
                    {acc.groups.map((g) => (
                      <Badge key={g} tone="neutral">
                        {g}
                      </Badge>
                    ))}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-3 text-2xs text-fg-tertiary">
                    {acc.email ? <span>{acc.email}</span> : null}
                    <span>
                      {t("common.createdAt")} <Time ts={acc.created_at * 1000} now={now} />
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setEditUser(acc);
                      setEditGroups(acc.groups.join(", "));
                    }}
                  >
                    {t("sso.account.editGroups")}
                  </Button>
                  <ActionButton
                    op="sso.account.delete"
                    variant="danger"
                    icon={<Trash2 aria-hidden className="size-3.5" />}
                    question={t("sso.account.confirmDelete", { name: acc.username })}
                    onRun={() =>
                      void runAction(() => client.call("sso.account.delete", { name: acc.username }), t("sso.account.deleted")).then((ok) => {
                        if (ok) void qc.invalidateQueries({ queryKey: [...queryKeys.sso, "accounts"] });
                      })
                    }
                  >
                    {t("action.delete")}
                  </ActionButton>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardBody>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent title={t("sso.account.create")} description={t("sso.account.createHint")}>
          <div className="flex flex-col gap-3">
            <TextField label={t("sso.field.username")} value={username} onChange={(e) => setUsername(e.target.value)} />
            <TextField label={t("sso.field.displayName")} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            <TextField label={t("sso.field.email")} value={email} onChange={(e) => setEmail(e.target.value)} />
            <TextField label={t("sso.field.password")} type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <TextField label={t("sso.field.groups")} value={groupsText} onChange={(e) => setGroupsText(e.target.value)} placeholder="ops, devs" />
            <div className="mt-2 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setCreateOpen(false)}>
                {t("action.cancel")}
              </Button>
              <ActionButton
                op="sso.account.create"
                variant="primary"
                blocked={!username.trim() || password.length < 12 ? t("sso.account.createHint") : undefined}
                onRun={() => void handleCreate()}
              >
                {t("action.create")}
              </ActionButton>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editUser)} onOpenChange={(o) => !o && setEditUser(null)}>
        <DialogContent title={t("sso.account.editGroups")} description={editUser?.username ?? ""}>
          <div className="flex flex-col gap-3">
            <TextField label={t("sso.field.groups")} value={editGroups} onChange={(e) => setEditGroups(e.target.value)} placeholder="ops, devs" />
            <div className="mt-2 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEditUser(null)}>
                {t("action.cancel")}
              </Button>
              <ActionButton op="sso.account.groups.set" variant="primary" onRun={() => void handleSaveGroups()}>
                {t("action.save")}
              </ActionButton>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function SsoSessionsTab() {
  const { t } = useI18n();
  const client = useAppClient();
  const qc = useQueryClient();
  const runAction = useRunAction();
  const now = useNow();

  const { data: sessions = [], isLoading, error, refetch } = useQuery<SSOSessionInfo[]>({
    queryKey: [...queryKeys.sso, "sessions"],
    queryFn: () => client.call("sso.session.list"),
  });

  return (
    <Card>
      <CardHeader title={t("sso.tab.sessions")} description={t("sso.session.desc")} />
      <CardBody>
        {error ? (
          <ErrorCallout error={error} onRetry={() => void refetch()} />
        ) : isLoading ? (
          <div className="py-6 text-center text-sm text-fg-tertiary">{t("state.loading")}</div>
        ) : sessions.length === 0 ? (
          <EmptyState icon={<Key aria-hidden className="size-5" />} title={t("sso.session.empty")} description={t("sso.session.emptyDesc")} />
        ) : (
          <div className="flex flex-col divide-y divide-line-subtle">
            {sessions.map((s) => (
              <div key={s.id_hash} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-medium text-fg">{s.username}</span>
                    {s.groups.map((g) => (
                      <Badge key={g} tone="neutral">
                        {g}
                      </Badge>
                    ))}
                  </div>
                  <p className="mt-1 font-mono text-2xs text-fg-tertiary">
                    {s.id_hash.slice(0, 12)} · {t("sso.session.expires")} <Time ts={s.expires_at * 1000} now={now} />
                  </p>
                </div>
                <ActionButton
                  op="sso.session.revoke"
                  variant="danger"
                  question={t("sso.session.confirmRevoke")}
                  onRun={() =>
                    void runAction(() => client.call("sso.session.revoke", { id_hash: s.id_hash }), t("sso.session.revoked")).then((ok) => {
                      if (ok) void qc.invalidateQueries({ queryKey: [...queryKeys.sso, "sessions"] });
                    })
                  }
                >
                  {t("action.revoke")}
                </ActionButton>
              </div>
            ))}
          </div>
        )}
      </CardBody>
    </Card>
  );
}

function SsoOidcTab() {
  const { t } = useI18n();
  const client = useAppClient();
  const qc = useQueryClient();
  const runAction = useRunAction();

  const { data: clients = [], isLoading, error, refetch } = useQuery<OIDCClientInfo[]>({
    queryKey: [...queryKeys.sso, "oidc-clients"],
    queryFn: () => client.call("sso.oidc.client.list"),
  });

  const { data: keys = [] } = useQuery<OIDCKeyInfo[]>({
    queryKey: [...queryKeys.sso, "oidc-keys"],
    queryFn: () => client.call("sso.oidc.key.list", {}),
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [clientId, setClientId] = useState("");
  const [signAlg, setSignAlg] = useState("EdDSA");
  const [redirectUris, setRedirectUris] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [note, setNote] = useState("");
  const [createdSecret, setCreatedSecret] = useState<OIDCClientCreated | null>(null);
  const [copied, setCopied] = useState(false);

  const discoveryUrl = `${globalThis.location?.origin ?? ""}/sso/oidc/.well-known/openid-configuration`;

  const handleCreate = async () => {
    const uris = redirectUris
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const ok = await runAction(async () => {
      const res = await client.call("sso.oidc.client.create", {
        id: clientId.trim(),
        sign_alg: signAlg,
        public: isPublic,
        ...(uris.length ? { redirect_uris: uris } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      setCreatedSecret(res);
      return res;
    }, t("sso.oidc.created"));
    if (ok) {
      setCreateOpen(false);
      setClientId("");
      setRedirectUris("");
      setNote("");
      void qc.invalidateQueries({ queryKey: [...queryKeys.sso, "oidc-clients"] });
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <Card>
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
            <Button variant="primary" size="sm" icon={<Plus aria-hidden className="size-3.5" />} onClick={() => setCreateOpen(true)}>
              {t("sso.oidc.createClient")}
            </Button>
          }
        />
        <CardBody>
          {error ? (
            <ErrorCallout error={error} onRetry={() => void refetch()} />
          ) : isLoading ? (
            <div className="py-6 text-center text-sm text-fg-tertiary">{t("state.loading")}</div>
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
                      void runAction(() => client.call("sso.oidc.client.delete", { name: c.id }), t("sso.oidc.deleted")).then((ok) => {
                        if (ok) void qc.invalidateQueries({ queryKey: [...queryKeys.sso, "oidc-clients"] });
                      })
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

      <Card>
        <CardHeader title={t("sso.oidc.keysTitle")} description={t("sso.oidc.keysDesc")} />
        <CardBody className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            {(["EdDSA", "ES256", "RS256"] as const).map((alg) => (
              <ActionButton
                key={alg}
                op="sso.oidc.key.rotate"
                variant="secondary"
                icon={<RefreshCw aria-hidden className="size-3.5" />}
                question={t("sso.oidc.confirmRotate", { alg })}
                onRun={() =>
                  void runAction(() => client.call("sso.oidc.key.rotate", { alg }), t("sso.oidc.rotated", { alg })).then((ok) => {
                    if (ok) void qc.invalidateQueries({ queryKey: [...queryKeys.sso, "oidc-keys"] });
                  })
                }
              >
                {t("sso.oidc.rotateAlg", { alg })}
              </ActionButton>
            ))}
          </div>
          {keys.length > 0 ? (
            <div className="flex flex-col divide-y divide-line-subtle pt-2">
              {keys.map((k) => (
                <div key={k.id} className="flex items-center justify-between py-2 text-xs">
                  <span className="font-mono text-fg">{k.id}</span>
                  <div className="flex items-center gap-2">
                    <Badge tone="neutral">{k.alg}</Badge>
                    {k.current ? <Badge tone="success">{t("common.current")}</Badge> : null}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </CardBody>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent title={t("sso.oidc.createClient")} description={t("sso.oidc.createClientHint")}>
          <div className="flex flex-col gap-3">
            <TextField label="Client ID" value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="grafana" />
            <Select
              label={t("sso.oidc.signAlg")}
              value={signAlg}
              onValueChange={setSignAlg}
              options={[
                { value: "EdDSA", label: "EdDSA" },
                { value: "ES256", label: "ES256" },
                { value: "RS256", label: "RS256" },
              ]}
            />
            <TextField
              label={t("sso.oidc.redirectUris")}
              value={redirectUris}
              onChange={(e) => setRedirectUris(e.target.value)}
              placeholder="https://app.example.com/callback"
            />
            <Switch label={t("sso.oidc.publicClient")} checked={isPublic} onCheckedChange={setIsPublic} />
            <TextField label={t("common.note")} value={note} onChange={(e) => setNote(e.target.value)} />
            <div className="mt-2 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setCreateOpen(false)}>
                {t("action.cancel")}
              </Button>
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
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SsoTicketsTab() {
  const { t } = useI18n();
  const client = useAppClient();
  const runAction = useRunAction();
  const [lastKeyId, setLastKeyId] = useState<string | null>(null);

  return (
    <Card>
      <CardHeader title={t("sso.tab.tickets")} description={t("sso.tickets.desc")} />
      <CardBody className="flex flex-col gap-4">
        <p className="text-sm text-fg-secondary">{t("sso.tickets.hint")}</p>
        {lastKeyId ? (
          <p className="font-mono text-xs text-state-success">{t("sso.tickets.rotated", { id: lastKeyId })}</p>
        ) : null}
        <div>
          <ActionButton
            op="sso.key.rotate"
            variant="danger"
            icon={<RefreshCw aria-hidden className="size-3.5" />}
            question={t("sso.tickets.confirmRotate")}
            onRun={() =>
              void runAction(async () => {
                const res = await client.call("sso.key.rotate", {});
                setLastKeyId(res.key_id);
                return res;
              }, t("sso.tickets.rotateSuccess"))
            }
          >
            {t("sso.tickets.rotate")}
          </ActionButton>
        </div>
      </CardBody>
    </Card>
  );
}
