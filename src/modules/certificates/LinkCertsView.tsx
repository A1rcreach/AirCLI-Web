import { useState } from "react";
import { Ban, Copy, KeyRound, RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { formatDateTime, formatRelative } from "../../i18n/format";
import type { MessageKey } from "../../i18n/locale";
import { Badge, type BadgeTone } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Skeleton } from "../../components/base/Skeleton";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { Fields } from "../../components/composite/Fields";
import { HashText } from "../../components/composite/HashText";
import { ResourceView } from "../../components/composite/ResourceView";
import { useResource } from "../../primitive/async";
import { useNow } from "../../primitive/time";
import { describeCause, useAvailability } from "../../access";
import { AppLink } from "../../routing";
import { useCertSource } from "./cert-source-context";
import { currentLinkCert, linkCertState, pemBlocks, pemFingerprint, type LinkCertState } from "./model";
import { RevokeLinkDialog } from "./RevokeLinkDialog";
import type { LinkCert } from "./source";

const STATE: Record<LinkCertState, { tone: BadgeTone; key: MessageKey }> = {
  current: { tone: "success", key: "cert.link.state.current" },
  superseded: { tone: "neutral", key: "cert.link.state.superseded" },
  revoked: { tone: "danger", key: "cert.link.state.revoked" },
  expired: { tone: "warning", key: "cert.expired" },
};

/**
 * /certificates?view=link：守护进程链路 CA 与 CTL 链路证书（cert.link.list，admin-only）。
 * 吊销当前证书（cert.link.revoke）会在同一步换发下一张，确认档按后端声明。远程 CLI 证书在身份 › 令牌。
 */
export function LinkCertsView() {
  const { t } = useI18n();
  const a = useAvailability("cert.link.list");
  if (a.state === "pending") return <Skeleton className="h-24 w-full" />;
  if (a.state === "unavailable") return <p className="rounded-lg border border-dashed border-line-strong p-4 text-sm text-fg-tertiary">{t("cert.link.unavailable", { reason: describeCause(a.cause, t) })}</p>;
  return <LinkCertsBody />;
}

function LinkCertsBody() {
  const { t, locale } = useI18n();
  const source = useCertSource();
  const now = useNow();
  const certs = useResource((signal) => source.links(signal), [source]);
  const [revoking, setRevoking] = useState<LinkCert | null>(null);
  const revoke = useAvailability("cert.link.revoke");
  const revokeReason = revoke.state === "unavailable" ? describeCause(revoke.cause, t) : undefined;
  return (
    <ResourceView resource={certs}>
      {(all) => {
        const current = currentLinkCert(all);
        const rows = [...all].reverse();
        const columns: Column<LinkCert>[] = [
          { key: "gen", header: t("cert.link.col.generation"), cell: (c) => <span className="font-mono text-sm font-medium text-fg">{"#" + c.generation}</span>, className: "w-20" },
          { key: "serial", header: t("cert.link.col.serial"), cell: (c) => <HashText value={c.serial} size={20} /> },
          {
            key: "until",
            header: t("cert.col.notAfter"),
            cell: (c) => (
              <span className="flex flex-col">
                <span className="font-mono text-xs text-fg-secondary">{formatDateTime(locale, c.notAfter)}</span>
                <span className="text-xs text-fg-tertiary">{formatRelative(locale, c.notAfter, now)}</span>
              </span>
            ),
          },
          { key: "fp", header: t("cert.fingerprint"), cell: (c) => <HashText value={c.fingerprint} size={16} /> },
          {
            key: "state",
            header: t("cert.col.status"),
            cell: (c) => {
              const s = STATE[linkCertState(c, current, now)];
              return (
                <span className="flex flex-col gap-0.5">
                  <Badge tone={s.tone} dot>
                    {t(s.key)}
                  </Badge>
                  {c.revokedAt ? <span className="text-xs text-fg-tertiary">{formatDateTime(locale, c.revokedAt)}</span> : null}
                </span>
              );
            },
          },
        ];
        return (
          <div className="flex flex-col gap-5">
            <CaCard current={current ?? all.at(-1)} />
            <section aria-label={t("cert.link.title")} className="flex flex-col gap-3">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-sm font-medium text-fg-secondary">{t("cert.link.title")}</h2>
                  <p className="max-w-3xl text-xs text-fg-tertiary">{t("cert.link.desc")}</p>
                </div>
                <div className="flex gap-2">
                  <Button icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={certs.reload}>
                    {t("common.refresh")}
                  </Button>
                  <Button variant="danger" icon={<Ban aria-hidden className="size-3.5" />} unavailableReason={revokeReason ?? (current ? undefined : t("cert.link.noCurrent"))} onClick={() => current && setRevoking(current)}>
                    {t("cert.link.revoke")}
                  </Button>
                </div>
              </div>
              <DataTable label={t("cert.link.table")} columns={columns} rows={rows} rowKey={(c) => c.serial} selectedKey={current?.serial ?? null} rowTone={(c) => (c.revokedAt ? "muted" : undefined)} empty={t("cert.link.empty")} />
              <p className="text-xs text-fg-tertiary">
                {t("cert.link.remoteNote")}{" "}
                <AppLink to="/identity/tokens" search={{ kind: "remote" }} className="text-accent-fg hover:underline">
                  {t("cert.link.remoteLink")}
                </AppLink>
              </p>
            </section>
            {revoking ? (
              <RevokeLinkDialog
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

/** 链路 CA：没有单独的 op，CA 证书就是每张链路证书 PEM 里的第二张；指纹在浏览器里算。 */
function CaCard({ current }: { current: LinkCert | undefined }) {
  const { t } = useI18n();
  const ca = current ? pemBlocks(current.certificate)[1] : undefined;
  const fp = useResource((): Promise<string | null> => (ca ? pemFingerprint(ca) : Promise.resolve(null)), [ca]);
  const [copied, setCopied] = useState(false);
  const title = t("cert.ca.title");
  return (
    <section aria-label={title} className="material-glass flex flex-col gap-3 rounded-lg p-4">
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
            [t("cert.fingerprint"), fp.status === "ready" && fp.data ? fp.data.replace(/(..)(?=.)/g, "$1:") : fp.status === "loading" ? "…" : t("cert.ca.unreadable"), { mono: true }],
            [t("cert.ca.issued"), current ? t("cert.ca.issuedValue", { n: current.generation }) : ""],
          ]}
        />
      ) : (
        <p className="text-xs text-fg-tertiary">{t("cert.ca.none")}</p>
      )}
    </section>
  );
}
