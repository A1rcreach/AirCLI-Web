import { useState, type ReactNode } from "react";
import { KeyRound, RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";

import { Button } from "../../components/base/Button";
import { Badge } from "../../components/base/Badge";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ResourceView } from "../../components/composite/ResourceView";
import { TabLinks } from "../../components/composite/TabLinks";
import { Time } from "../../components/composite/Time";
import { ActionButton } from "../../components/composite/ActionButton";
import { useRunAction } from "../../components/composite/run-action";
import { ListDetailContext } from "../../components/composite/list-detail";
import { useResource, type LiveResource } from "../../primitive/async";
import { useNow } from "../../primitive/time";
import { useNavigation } from "../../routing";
import { IdentityScaffold } from "./IdentityScaffold";
import { useIdentitySource } from "./identity-source-context";
import type { CredentialKind } from "./model";
import { SIGN_ALGS, type OidcClient, type OidcKey, type RemoteCert } from "./source";

/**
 * /identity/credentials（?kind=client|key|remote，默认 client）：OIDC 客户端、签名密钥、远程命令行 证书。
 * 三类都是“让别的程序以某个身份进来”的凭据，所以放在身份下；站点证书在 /certificates。
 */
export function CredentialsView({ kind, detail }: { kind: CredentialKind; detail: ReactNode }) {
  const { t } = useI18n();
  const source = useIdentitySource();
  const { navigate } = useNavigation();
  const [selected, setSelected] = useState<string | null>(null);
  const resource: LiveResource<readonly (OidcClient | OidcKey | RemoteCert)[]> = useResource(
    (signal): Promise<readonly (OidcClient | OidcKey | RemoteCert)[]> => (kind === "client" ? source.clients(signal) : kind === "key" ? source.keys(signal) : source.remoteCerts(signal)),
    [source, kind],
  );
  const open = (id: string) => void navigate({ to: "/identity/credentials/$kind/$id", params: { kind, id }, search: kind === "client" ? {} : { kind } });
  return (
    <ListDetailContext.Provider value={{ reload: resource.reload, setSelected }}>
      <IdentityScaffold
        section="credentials"
        actions={
          <Button icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={resource.reload}>
            {t("common.refresh")}
          </Button>
        }
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <TabLinks
            label={t("identity.credentials")}
            tabs={[
              { key: "client", label: t("identity.credentials.client"), to: "/identity/credentials", search: {}, current: kind === "client" },
              { key: "key", label: t("identity.credentials.key"), to: "/identity/credentials", search: { kind: "key" }, current: kind === "key" },
              { key: "remote", label: t("identity.credentials.remote"), to: "/identity/credentials", search: { kind: "remote" }, current: kind === "remote" },
            ]}
          />
          {kind === "key" ? <RotateButtons onDone={resource.reload} /> : null}
        </div>
        <p className="mb-3 text-sm text-fg-tertiary">{t(("identity.credentials." + kind + ".desc") as "identity.credentials.client.desc")}</p>
        <ResourceView resource={resource}>
          {(rows) =>
            kind === "client" ? (
              <ClientsTable rows={rows as readonly OidcClient[]} selected={selected} onOpen={open} />
            ) : kind === "key" ? (
              <KeysTable rows={rows as readonly OidcKey[]} selected={selected} onOpen={open} />
            ) : (
              <RemoteTable rows={rows as readonly RemoteCert[]} selected={selected} onOpen={open} />
            )
          }
        </ResourceView>
      </IdentityScaffold>
      {detail}
    </ListDetailContext.Provider>
  );
}

function RotateButtons({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const source = useIdentitySource();
  const run = useRunAction();
  return (
    <div className="flex flex-wrap gap-2">
      {SIGN_ALGS.map((alg) => (
        <ActionButton key={alg} op="identity.oidc.key.rotate" subject={alg} icon={<KeyRound aria-hidden className="size-3.5" />} question={t("identity.key.rotateQuestion", { alg })} onRun={() => void run(() => source.rotateKey(alg), t("identity.key.rotated", { alg })).then((ok) => ok && onDone())}>
          {t("identity.key.rotate", { alg })}
        </ActionButton>
      ))}
    </div>
  );
}

const date = (ts: number, now: number) => <Time ts={ts} now={now} className="whitespace-nowrap font-mono text-xs text-fg-tertiary" />;

function ClientsTable({ rows, selected, onOpen }: { rows: readonly OidcClient[]; selected: string | null; onOpen: (id: string) => void }) {
  const { t } = useI18n();
  const now = useNow();
  const columns: Column<OidcClient>[] = [
    { key: "id", header: t("identity.client.id"), priority: "primary", cell: (c) => <span className="flex flex-col"><span className="font-mono text-sm font-medium text-fg">{c.id}</span>{c.note ? <span className="text-xs text-fg-tertiary">{c.note}</span> : null}</span> },
    { key: "type", header: t("identity.client.type"), priority: "meta", cell: (c) => <Badge tone={c.public ? "info" : "neutral"}>{t(c.public ? "identity.client.public" : "identity.client.confidential")}</Badge> },
    { key: "alg", header: t("identity.client.alg"), priority: "omit", className: "whitespace-nowrap", cell: (c) => <span className="whitespace-nowrap font-mono text-xs text-fg-secondary">{c.signAlg}</span> },
    { key: "account", header: t("identity.client.account"), priority: "secondary", cell: (c) => (c.account ? <span className="font-mono text-xs">{c.account}</span> : <span className="text-fg-tertiary">—</span>) },
    { key: "redirects", header: t("identity.client.redirects"), priority: "secondary", cell: (c) => <span className="truncate font-mono text-xs text-fg-secondary">{c.redirectUris[0] ?? "—"}{c.redirectUris.length > 1 ? " +" + (c.redirectUris.length - 1) : ""}</span> },
    { key: "created", header: t("identity.col.created"), priority: "omit", cell: (c) => date(c.createdAt, now) },
  ];
  return <DataTable label={t("identity.credentials.client")} columns={columns} rows={rows} rowKey={(c) => c.id} selectedKey={selected} onSelect={(c) => onOpen(c.id)} empty={t("identity.client.empty")} />;
}

function KeysTable({ rows, selected, onOpen }: { rows: readonly OidcKey[]; selected: string | null; onOpen: (id: string) => void }) {
  const { t, format } = useI18n();
  const now = useNow();
  const columns: Column<OidcKey>[] = [
    { key: "id", header: t("identity.key.id"), cell: (k) => <span className="font-mono text-xs text-fg">{k.id}</span> },
    { key: "alg", header: t("identity.client.alg"), cell: (k) => <span className="font-mono text-xs text-fg-secondary">{k.alg}</span> },
    { key: "state", header: t("identity.col.state"), cell: (k) => (k.current ? <Badge tone="success" dot>{t("identity.key.current")}</Badge> : <Badge tone="warning">{t("identity.key.retiring", { when: format.relative(k.retireAt, now) })}</Badge>) },
    { key: "created", header: t("identity.col.created"), cell: (k) => date(k.createdAt, now) },
  ];
  const sorted = [...rows].sort((a, b) => a.alg.localeCompare(b.alg) || Number(b.current) - Number(a.current) || b.createdAt - a.createdAt);
  return <DataTable label={t("identity.credentials.key")} columns={columns} rows={sorted} rowKey={(k) => k.id} selectedKey={selected} onSelect={(k) => onOpen(k.id)} empty={t("identity.key.empty")} />;
}

function RemoteTable({ rows, selected, onOpen }: { rows: readonly RemoteCert[]; selected: string | null; onOpen: (id: string) => void }) {
  const { t, format } = useI18n();
  const now = useNow();
  // 一个名字有多代证书，行键用序列号；详情地址用名字，高亮它当前（或最新）的那张
  const mine = rows.filter((c) => c.name === selected);
  const selectedSerial = ([...mine].reverse().find((c) => !c.revokedAt) ?? mine.at(-1))?.serial ?? null;
  const columns: Column<RemoteCert>[] = [
    { key: "name", header: t("identity.remote.name"), cell: (c) => <span className="font-mono text-sm font-medium text-fg">{c.name}</span> },
    { key: "gen", header: t("identity.remote.generation"), cell: (c) => <span className="font-mono text-xs text-fg-secondary">{c.generation}</span> },
    { key: "serial", header: t("identity.remote.serial"), cell: (c) => <span className="font-mono text-xs text-fg-tertiary">{c.serial.slice(0, 16)}</span> },
    { key: "until", header: t("cert.col.notAfter"), cell: (c) => <span className="flex flex-col"><span className="font-mono text-xs text-fg-secondary">{format.dateTime(c.notAfter)}</span><span className="text-xs text-fg-tertiary">{format.relative(c.notAfter, now)}</span></span> },
    { key: "state", header: t("identity.col.state"), cell: (c) => <RemoteState cert={c} now={now} /> },
  ];
  return <DataTable label={t("identity.credentials.remote")} columns={columns} rows={rows} rowKey={(c) => c.serial} selectedKey={selectedSerial} rowTone={(c) => (c.revokedAt ? "muted" : undefined)} onSelect={(c) => onOpen(c.name)} empty={t("identity.remote.empty")} />;
}

export function RemoteState({ cert, now }: { cert: RemoteCert; now: number }) {
  const { t } = useI18n();
  if (cert.revokedAt) return <Badge tone="neutral">{t("identity.remote.revoked")}</Badge>;
  if (cert.notAfter <= now) return <Badge tone="danger" dot>{t("cert.expired")}</Badge>;
  return <Badge tone="success" dot>{t("cert.valid")}</Badge>;
}
