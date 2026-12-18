import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, KeyRound, Plus, Trash2 } from "lucide-react";
import { useAppClient, queryKeys } from "../../api";
import { useI18n } from "../../i18n/i18n-context";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Select } from "../../components/base/Select";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../components/composite/ActionButton";
import { EmptyState } from "../../components/composite/EmptyState";
import { ErrorCallout } from "../../components/composite/ErrorCallout";
import { Time } from "../../components/composite/Time";
import { useNow } from "../../primitive/time";
import { useRunAction } from "../../components/composite/run-action";
import { IdentityScaffold } from "./IdentityScaffold";
import type { APITokenCreated, APITokenInfo } from "../../contract/contract";

const EXPIRY_OPTIONS = [
  { value: "0", labelKey: "tokens.expiry.never" },
  { value: String(7 * 86400), labelKey: "tokens.expiry.7d" },
  { value: String(30 * 86400), labelKey: "tokens.expiry.30d" },
  { value: String(90 * 86400), labelKey: "tokens.expiry.90d" },
] as const;

export function TokensView() {
  const { t } = useI18n();
  const client = useAppClient();
  const qc = useQueryClient();
  const runAction = useRunAction();
  const now = useNow();

  const { data: tokens = [], isLoading, error, refetch } = useQuery<APITokenInfo[]>({
    queryKey: [...queryKeys.identity, "tokens"],
    queryFn: () => client.call("identity.token.list", {}),
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [opsText, setOpsText] = useState("");
  const [nodesText, setNodesText] = useState("");
  const [servicesText, setServicesText] = useState("");
  const [expiry, setExpiry] = useState("2592000");
  const [createdToken, setCreatedToken] = useState<APITokenCreated | null>(null);
  const [copied, setCopied] = useState(false);

  const splitCSV = (raw: string) =>
    raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

  const handleCreate = async () => {
    const ops = splitCSV(opsText);
    const nodes = splitCSV(nodesText);
    const services = splitCSV(servicesText);
    const expSec = Number(expiry);
    const ok = await runAction(async () => {
      const res = await client.call("identity.token.create", {
        name: name.trim(),
        ...(ops.length ? { ops } : {}),
        ...(nodes.length ? { nodes } : {}),
        ...(services.length ? { services } : {}),
        ...(expSec > 0 ? { expires_in_seconds: expSec } : {}),
      });
      setCreatedToken(res);
      return res;
    }, t("tokens.created"));
    if (ok) {
      setCreateOpen(false);
      setName("");
      setOpsText("");
      setNodesText("");
      setServicesText("");
      void qc.invalidateQueries({ queryKey: [...queryKeys.identity, "tokens"] });
    }
  };

  return (
    <IdentityScaffold
      section="tokens"
      actions={
        <Button variant="primary" size="sm" icon={<Plus aria-hidden className="size-3.5" />} onClick={() => setCreateOpen(true)}>
          {t("tokens.create")}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        {createdToken ? (
          <Card className="border-accent/45 bg-accent-soft/20">
            <CardHeader title={t("tokens.secretOnceTitle")} description={t("tokens.secretOnceDesc")} />
            <CardBody className="flex flex-wrap items-center justify-between gap-3">
              <code className="break-all rounded-md bg-inset px-3 py-2 font-mono text-xs text-fg">{createdToken.token}</code>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  icon={copied ? <Check aria-hidden className="size-3.5 text-state-success" /> : <Copy aria-hidden className="size-3.5" />}
                  onClick={() => {
                    void globalThis.navigator?.clipboard?.writeText(createdToken.token);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1600);
                  }}
                >
                  {copied ? t("action.copied") : t("action.copy")}
                </Button>
                <Button size="sm" variant="primary" onClick={() => setCreatedToken(null)}>
                  {t("action.done")}
                </Button>
              </div>
            </CardBody>
          </Card>
        ) : null}

        <Card>
          <CardHeader title={t("tokens.title")} description={t("tokens.desc")} />
          <CardBody>
            {error ? (
              <ErrorCallout error={error} onRetry={() => void refetch()} />
            ) : isLoading ? (
              <div className="py-6 text-center text-sm text-fg-tertiary">{t("state.loading")}</div>
            ) : tokens.length === 0 ? (
              <EmptyState icon={<KeyRound aria-hidden className="size-5" />} title={t("tokens.empty")} description={t("tokens.emptyDesc")} />
            ) : (
              <div className="flex flex-col divide-y divide-line-subtle">
                {tokens.map((tok) => (
                  <div key={tok.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-medium text-fg">{tok.name}</span>
                        <span className="font-mono text-2xs text-fg-tertiary">{tok.account}</span>
                        {tok.revoked_at ? (
                          <Badge tone="danger">{t("tokens.revokedBadge")}</Badge>
                        ) : tok.expires_at && tok.expires_at * 1000 < now ? (
                          <Badge tone="warning">{t("tokens.expiredBadge")}</Badge>
                        ) : (
                          <Badge tone="success">{t("tokens.activeBadge")}</Badge>
                        )}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-2xs text-fg-tertiary">
                        {tok.ops?.length ? <Badge tone="neutral">ops: {tok.ops.join(", ")}</Badge> : null}
                        {tok.nodes?.length ? <Badge tone="neutral">nodes: {tok.nodes.join(", ")}</Badge> : null}
                        {tok.services?.length ? <Badge tone="neutral">services: {tok.services.join(", ")}</Badge> : null}
                        {!tok.ops?.length && !tok.nodes?.length && !tok.services?.length ? (
                          <span>{t("tokens.unscoped")}</span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-2xs text-fg-tertiary">
                        {t("common.createdAt")} <Time ts={tok.created_at * 1000} now={now} />
                        {tok.last_used_at ? (
                          <>
                            {" · "}
                            {t("tokens.lastUsed")} <Time ts={tok.last_used_at * 1000} now={now} />
                          </>
                        ) : null}
                      </p>
                    </div>
                    {!tok.revoked_at ? (
                      <ActionButton
                        op="identity.token.revoke"
                        variant="danger"
                        icon={<Trash2 aria-hidden className="size-3.5" />}
                        question={t("tokens.confirmRevoke", { name: tok.name })}
                        onRun={() =>
                          void runAction(() => client.call("identity.token.revoke", { id: tok.id }), t("tokens.revoked")).then((ok) => {
                            if (ok) void qc.invalidateQueries({ queryKey: [...queryKeys.identity, "tokens"] });
                          })
                        }
                      >
                        {t("action.revoke")}
                      </ActionButton>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent title={t("tokens.create")} description={t("tokens.createHint")}>
          <div className="flex flex-col gap-3">
            <TextField label={t("tokens.field.name")} value={name} onChange={(e) => setName(e.target.value)} placeholder="ci-deploy" />
            <TextField label={t("tokens.field.ops")} value={opsText} onChange={(e) => setOpsText(e.target.value)} placeholder="service.restart, service.show" />
            <TextField label={t("tokens.field.nodes")} value={nodesText} onChange={(e) => setNodesText(e.target.value)} placeholder="hk-01, sg-02" />
            <TextField label={t("tokens.field.services")} value={servicesText} onChange={(e) => setServicesText(e.target.value)} placeholder="nginx, api" />
            <Select
              label={t("tokens.field.expiry")}
              value={expiry}
              onValueChange={setExpiry}
              options={EXPIRY_OPTIONS.map((o) => ({ value: o.value, label: t(o.labelKey as Parameters<typeof t>[0]) }))}
            />
            <div className="mt-2 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setCreateOpen(false)}>
                {t("action.cancel")}
              </Button>
              <ActionButton
                op="identity.token.create"
                variant="primary"
                blocked={!name.trim() ? t("tokens.field.nameRequired") : undefined}
                onRun={() => void handleCreate()}
              >
                {t("action.create")}
              </ActionButton>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </IdentityScaffold>
  );
}
