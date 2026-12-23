import { EmptyState } from "../../components/composite/EmptyState";
import { useState } from "react";
import { Plus, RefreshCw, Copy, KeyRound } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../../components/base/Button";
import { Badge } from "../../components/base/Badge";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { TextField } from "../../components/base/TextField";
import { Select } from "../../components/base/Select";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ResourceView } from "../../components/composite/ResourceView";
import { ActionButton } from "../../components/composite/ActionButton";
import { useDomainQuery, queryKeys, useActionMutation } from "../../api";
import { useSources } from "../../app/sources-context";
import { unixSeconds, useNow } from "../../primitive/time";
import { NodesScaffold } from "./NodesScaffold";
import type { CreatedToken, JoinToken } from "./source";

/** /nodes/tokens：加入令牌；明文只在创建结果对话框出现一次。 */
export function TokensPage() {
  const { t, format } = useI18n();
  const source = useSources().nodes;
  const now = useNow();
  const tokens = useDomainQuery(queryKeys.hub.nodes.tokens, (signal) => source.listTokens(signal));
  const [createOpen, setCreateOpen] = useState(false);
  const [kind, setKind] = useState<"once" | "reusable">("once");
  const [label, setLabel] = useState("");
  const [expiresIn, setExpiresIn] = useState("3600");
  const [uses, setUses] = useState("1");
  const [created, setCreated] = useState<CreatedToken | null>(null);
  const [copied, setCopied] = useState(false);

  const columns: Column<JoinToken>[] = [
    { key: "label", header: t("nodes.token.label"), cell: (x) => <span>{x.label || "—"}<span className="ml-2 font-mono text-2xs text-fg-tertiary">{x.id}</span></span> },
    { key: "kind", header: t("nodes.token.kind"), cell: (x) => <Badge tone="info">{x.kind === "reusable" ? t("nodes.token.reusable") : t("nodes.token.once")}</Badge> },
    { key: "uses", header: t("nodes.token.usesLeft"), cell: (x) => String(x.usesLeft) },
    { key: "exp", header: t("nodes.token.expires"), cell: (x) => (x.expiresAt ? format.dateTime(unixSeconds(x.expiresAt)) : "—") },
    {
      key: "state",
      header: t("nodes.col.status"),
      cell: (x) =>
        x.revokedAt ? (
          <Badge tone="danger">{t("nodes.token.revoked")}</Badge>
        ) : x.expiresAt && x.expiresAt < now ? (
          <Badge tone="warning">{t("nodes.token.expired")}</Badge>
        ) : (
          <Badge tone="success" dot>
            {t("nodes.token.active")}
          </Badge>
        ),
    },
    {
      key: "act",
      header: "",
      cell: (x) =>
        x.revokedAt ? null : (
          <ActionButton
            op="node.token.revoke"
            resource={x.id}
            variant="danger"
            question={t("nodes.token.revokeQuestion")}
            onRun={() => void revokeToken.run(x.id)}
          >
            {t("nodes.token.revoke")}
          </ActionButton>
        ),
    },
  ];

  const submitCreate = async () => {
    const result = await source.createToken({
      kind,
      label: label.trim(),
      expiresIn: Math.max(60, Number(expiresIn) || 3600),
      uses: kind === "once" ? 1 : Math.max(1, Number(uses) || 1),
    });
    setCreated(result);
    setCreateOpen(false);
    setLabel("");
  };
  const createToken = useActionMutation({
    mutationFn: submitCreate,
    success: () => t("nodes.token.created"),
    invalidate: [queryKeys.hub.nodes.tokens],
  });
  const revokeToken = useActionMutation({
    mutationFn: (tokenId: string) => source.revokeToken(tokenId),
    success: () => t("nodes.token.revokedDone"),
    invalidate: [queryKeys.hub.nodes.tokens],
  });

  return (
    <NodesScaffold
      section="tokens"
      actions={
        <div className="flex gap-2">
          <Button icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={tokens.reload}>
            {t("common.refresh")}
          </Button>
          <Button variant="primary" icon={<Plus aria-hidden className="size-3.5" />} onClick={() => setCreateOpen(true)}>
            {t("nodes.token.create")}
          </Button>
        </div>
      }
    >
      <ResourceView resource={tokens}>
        {(list) => {
          const active = list.filter((x) => !x.revokedAt);
          return (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="type-title text-fg">{t("nodes.tab.tokens")}</h2>
                <p className="mt-1 text-sm text-fg-secondary">{t("nodes.token.listHint")}</p>
              </div>
              <span className="text-xs text-fg-tertiary">{t("nodes.token.count", { n: active.length })}</span>
            </div>
            {active.length === 0 ? (
              <EmptyState icon={<KeyRound className="size-5" />} title={t("nodes.token.empty")} description={t("nodes.token.emptyHint")} />
            ) : (
              <DataTable label={t("nodes.tab.tokens")} columns={columns} rows={active} rowKey={(x) => x.id} empty={t("nodes.token.empty")} />
            )}
          </div>
          );
        }}
      </ResourceView>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent
          title={t("nodes.token.create")}
          description={t("nodes.token.createDesc")}
          footer={
            <>
              <Button variant="ghost" onClick={() => setCreateOpen(false)}>
                {t("dialog.cancel")}
              </Button>
              <ActionButton op="node.token.create" variant="primary" onRun={() => void createToken.run()}>
                {t("nodes.token.create")}
              </ActionButton>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <Select
              label={t("nodes.token.kind")}
              value={kind}
              onValueChange={(v) => setKind(v as "once" | "reusable")}
              options={[
                { value: "once", label: t("nodes.token.once") },
                { value: "reusable", label: t("nodes.token.reusable") },
              ]}
            />
            <TextField label={t("nodes.token.label")} value={label} onChange={(e) => setLabel(e.target.value)} />
            <TextField label={t("nodes.token.expiresIn")} type="number" value={expiresIn} onChange={(e) => setExpiresIn(e.target.value)} description={t("nodes.token.expiresInHint")} />
            {kind === "reusable" ? <TextField label={t("nodes.token.uses")} type="number" value={uses} onChange={(e) => setUses(e.target.value)} /> : null}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={created !== null}
        onOpenChange={(open) => {
          if (!open) setCreated(null);
        }}
      >
        <DialogContent
          title={t("nodes.token.onceTitle")}
          description={t("nodes.token.onceHint")}
          footer={
            <Button variant="primary" onClick={() => setCreated(null)}>
              {t("nodes.token.onceAck")}
            </Button>
          }
        >
          {created ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-state-warning">{t("nodes.token.onceWarn")}</p>
              <div className="flex items-start gap-2 rounded-md border border-line bg-inset p-3">
                <code className="flex-1 break-all font-mono text-xs text-fg">{created.token}</code>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Copy aria-hidden className="size-3.5" />}
                  onClick={() => void navigator.clipboard?.writeText(created.token).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}
                >
                  {copied ? t("common.copied") : t("common.copy")}
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </NodesScaffold>
  );
}
