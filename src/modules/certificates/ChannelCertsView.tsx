import { useState } from "react";
import { Ban, Copy, KeyRound, Lock, RefreshCw } from "lucide-react";
import { EmptyState } from "../../components/composite/EmptyState";
import { useI18n } from "../../i18n/i18n-context";

import type { MessageKey } from "../../i18n/locale";
import { Badge, type BadgeTone } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { TableSkeleton } from "../../components/base/Skeleton";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { Fields } from "../../components/composite/Fields";
import { HashText } from "../../components/composite/HashText";
import { ResourceView } from "../../domain-ui/composite/ResourceView";
import { useDomainQuery, queryKeys } from "../../api";
import { useSources } from "../../ports";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { describeCause, useAvailability } from "../../access";
import { AppLink } from "../../navigation";
import { currentChannelCert, channelCertState, pemBlocks, pemFingerprint, type ChannelCertState } from "./model";
import { RevokeChannelCertDialog } from "./RevokeChannelCertDialog";
import type { ChannelCert } from "./source";

const STATE: Record<ChannelCertState, { tone: BadgeTone; key: MessageKey }> = {
  current: { tone: "success", key: "cert.channel.state.current" },
  superseded: { tone: "neutral", key: "cert.channel.state.superseded" },
  revoked: { tone: "danger", key: "cert.channel.state.revoked" },
  expired: { tone: "warning", key: "cert.expired" },
};

/**
 * /certificates?view=channel：主机代理内部通道 CA 与控制服务内部通道证书（cert.channel.list，admin-only）。
 * 吊销当前证书（cert.channel.revoke）会在同一步换发下一张，确认档按后端声明。远程命令行 证书在身份 › 令牌。
 */
export function ChannelCertsView() {
  const i18n = useI18n();
  const { t } = i18n;
  const a = useAvailability("cert.channel.list");
  if (a.state === "pending") return <TableSkeleton rows={4} columns={4} />;
  if (a.state === "unavailable") return <EmptyState size="sm" icon={<Lock className="size-5" />} title={t("cert.channel.unavailable", { reason: describeCause(a.cause, i18n) })} />;
  return <ChannelCertsBody />;
}

function ChannelCertsBody() {
  const i18n = useI18n();
  const { t, format } = i18n;
  const source = useSources().certs;
  const now = useNow();
  const certs = useDomainQuery(queryKeys.hub.certs.channel, (signal) => source.listChannelCerts(signal));
  const [revoking, setRevoking] = useState<ChannelCert | null>(null);
  const revoke = useAvailability("cert.channel.revoke");
  const revokeReason = revoke.state === "unavailable" ? describeCause(revoke.cause, i18n) : undefined;
  return (
    <ResourceView resource={certs}>
      {(state) => {
        if (!state.configured) {
          return <EmptyState size="sm" icon={<Lock aria-hidden className="size-5" />} title={t("cert.linkCa.unconfiguredTitle")} description={t("cert.linkCa.unconfiguredDesc")} />;
        }
        const all = state.certs;
        const current = currentChannelCert(all);
        const rows = [...all].reverse();
        const columns: Column<ChannelCert>[] = [
          { key: "gen", header: t("cert.channel.col.generation"), priority: "primary", cell: (c) => <span className="font-mono text-sm font-medium text-fg">{"#" + c.generation}</span>, className: "w-20" },
          { key: "serial", header: t("cert.channel.col.serial"), priority: "secondary", cell: (c) => <HashText value={c.serial} size={20} /> },
          {
            key: "until",
            header: t("cert.col.notAfter"),
            priority: "secondary",
            cell: (c) => (
              <span className="flex flex-col">
                <span className="font-mono text-xs text-fg-secondary">{format.dateTime(unixSeconds(c.notAfter))}</span>
                <span className="text-xs text-fg-tertiary">{format.relative(unixSeconds(c.notAfter), now)}</span>
              </span>
            ),
          },
          { key: "fp", header: t("cert.fingerprint"), priority: "omit", cell: (c) => <HashText value={c.fingerprint} size={16} /> },
          {
            key: "state",
            header: t("cert.col.status"),
            priority: "meta",
            cell: (c) => {
              const s = STATE[channelCertState(c, current, now)];
              return (
                <span className="flex flex-col gap-0.5">
                  <Badge tone={s.tone} dot>
                    {t(s.key)}
                  </Badge>
                  {c.revokedAt ? <span className="text-xs text-fg-tertiary">{format.dateTime(unixSeconds(c.revokedAt))}</span> : null}
                </span>
              );
            },
          },
        ];
        return (
          <div className="flex flex-col gap-5">
            <CaCard
              current={current ?? all.at(-1)}
              activeCurrent={current}
              revokeReason={revokeReason}
              onRevoke={() => current && setRevoking(current)}
            />
            <section aria-label={t("cert.channel.title")} className="flex flex-col gap-3">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-sm font-medium text-fg-secondary">{t("cert.channel.title")}</h2>
                  <p className="max-w-3xl text-xs text-fg-tertiary">{t("cert.channel.desc")}</p>
                </div>
                <Button icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={certs.reload}>
                  {t("common.refresh")}
                </Button>
              </div>
              <DataTable label={t("cert.channel.table")} columns={columns} rows={rows} rowKey={(c) => c.serial} selectedKey={current?.serial ?? null} rowTone={(c) => (c.revokedAt ? "muted" : undefined)} empty={t("cert.channel.empty")} />
              <p className="text-xs text-fg-tertiary">
                {t("cert.channel.remoteNote")}{" "}
                <AppLink to="/governance/identity/credentials" search={{ kind: "remote" }} className="text-accent-fg hover:underline">
                  {t("cert.channel.remoteLink")}
                </AppLink>
              </p>
            </section>
            {revoking ? (
              <RevokeChannelCertDialog
                cert={revoking}
                onClose={() => setRevoking(null)}
                onDone={() => {
                  setRevoking(null);
                  certs.reload();
                }}
              />
            ) : null}
          </div>
        );
      }}
    </ResourceView>
  );
}

/** 内部通道 CA：没有单独的 op，CA 证书就是每张内部通道证书 PEM 里的第二张；指纹在浏览器里算。 */
function CaCard({
  current,
  activeCurrent,
  revokeReason,
  onRevoke,
}: {
  current: ChannelCert | undefined;
  activeCurrent: ChannelCert | undefined;
  revokeReason: string | undefined;
  onRevoke: () => void;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const ca = current ? pemBlocks(current.certificate)[1] : undefined;
  const fp = useDomainQuery(queryKeys.hub.certs.caFingerprint(ca ?? ""), () => (ca ? pemFingerprint(ca) : Promise.resolve(null)));
  const [copied, setCopied] = useState(false);
  const title = t("cert.ca.title");
  return (
    <section aria-label={title} data-surface="panel" data-panel-tone="glass" className="flex flex-col gap-3 rounded-lg p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-medium text-fg-secondary">
          <KeyRound aria-hidden className="size-4 text-accent-fg" />
          {title}
        </h2>
        {ca ? (
          <Button size="sm" variant="ghost" icon={<Copy aria-hidden className="size-3.5" />} onClick={() => void navigator.clipboard?.writeText(ca).then(() => setCopied(true))}>
            {copied ? t("common.copied") : t("cert.ca.copy")}
          </Button>
        ) : null}
      </header>
      <p className="max-w-3xl text-sm text-fg-secondary">{t("cert.ca.desc")}</p>
      {ca ? (
        <Fields
          items={[
            [t("cert.fingerprint"), fp.data ? fp.data.replace(/(..)(?=.)/g, "$1:") : fp.isPending ? "…" : t("cert.ca.unreadable"), { mono: true }],
            [t("cert.ca.issued"), current ? t("cert.ca.issuedValue", { n: current.generation }) : ""],
          ]}
        />
      ) : (
        <p className="text-xs text-fg-tertiary">{t("cert.ca.none")}</p>
      )}
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3 rounded-md border border-state-danger/25 bg-(image:--danger-zone-bg) px-3.5 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-state-danger">{t("cert.channel.dangerTitle")}</p>
          <p className="mt-0.5 text-2xs text-fg-tertiary">{t("cert.channel.dangerDesc")}</p>
        </div>
        <Button
          size="sm"
          variant="danger"
          icon={<Ban aria-hidden className="size-3.5" />}
          unavailableReason={revokeReason ?? (activeCurrent ? undefined : t("cert.channel.noCurrent"))}
          onClick={onRevoke}
        >
          {t("cert.channel.revoke")}
        </Button>
      </div>
    </section>
  );
}
