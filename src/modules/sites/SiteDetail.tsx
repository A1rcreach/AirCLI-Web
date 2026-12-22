import { useCallback, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { InspectorContent } from "../../layout/InspectorContent";
import { Button } from "../../components/base/Button";
import { ActionButton } from "../../components/composite/ActionButton";
import { Fields } from "../../components/composite/Fields";
import { HashText } from "../../components/composite/HashText";
import { useListDetail } from "../../components/composite/list-detail";
import { ResourceView } from "../../components/composite/ResourceView";
import { useHostQuery, useActionMutation, queryKeys, queryMatchers } from "../../api";
import { useSources } from "../../app/sources-context";
import { describeCause, useAvailability } from "../../access";
import { AppLink, useCurrentHostId, useNavigation } from "../../routing";
import { SiteDialog } from "./SiteDialog";
import { SiteTopologyCard } from "./SiteTopologyCard";
import type { SiteSearch } from "./model";

/** /sites/$name：站点详情，进详情面板。没有单独的 show op，数据来自 gateway.site.list，所以和列表一致。 */
export function SiteDetail({ name, search }: { name: string; search: SiteSearch }) {
  const i18n = useI18n();
  const { t } = i18n;
  const source = useSources().gateway;
  useListDetail(name);
  const deleteSite = useActionMutation({
    mutationFn: () => source.deleteSite(name),
    success: () => t("sites.deleted", { name }),
    invalidate: [queryMatchers.hostSites],
    onSuccess: () => close(),
  });
  const { navigate } = useNavigation();
  const hostId = useCurrentHostId();
  const sites = useHostQuery((n) => queryKeys.host.sites.list(n), (signal) => source.sites(signal));
  const status = useHostQuery((n) => queryKeys.host.sites.status(n), (signal) => source.status(signal));
  const [editing, setEditing] = useState(false);
  const edit = useAvailability("gateway.site.set");
  const editReason = edit.state === "unavailable" ? describeCause(edit.cause, i18n) : undefined;
  const close = useCallback(() => void navigate({ to: "/hosts/$hostId/sites", params: { hostId }, search: { ...search } }), [hostId, navigate, search]);
  const remove = async () => {
    await deleteSite.run();
  };
  return (
    <InspectorContent title={name} onClose={close}>
      <ResourceView resource={sites}>
        {(all) => {
          const site = all.find((s) => s.name === name);
          if (!site) return <p className="text-sm text-fg-tertiary">{t("sites.missing", { name })}</p>;
          const current = status.data;
          const placed = current?.certs.find((c) => c.name === site.cert);
          return (
            <>
              <SiteTopologyCard site={site} placedCert={placed} compact />
              <Fields
                items={[
                  [t("sites.col.hosts"), <ul key="h" className="flex flex-col gap-0.5 font-mono text-xs">{site.hosts.map((h) => <li key={h}>{h}</li>)}</ul>],
                  [
                    t("sites.col.cert"),
                    site.cert ? (
                      <AppLink key="c" to="/hosts/$hostId/certificates/$name" params={{ hostId, name: site.cert }} className="font-mono text-xs text-accent-fg hover:underline">
                        {site.cert}
                      </AppLink>
                    ) : (
                      t("sites.noCert.detail")
                    ),
                  ],
                  [t("sites.col.target"), placed?.target ?? "", { mono: true }],
                  [t("cert.fingerprint"), placed ? <HashText key="f" value={placed.fingerprint} size={24} /> : site.cert ? t("sites.notPlaced") : ""],
                ]}
              />
              <section className="flex flex-col gap-2">
                <p className="type-overline">{t("sites.col.routes")}</p>
                <ul className="flex flex-col divide-y divide-line-subtle rounded-md border border-line-subtle bg-surface">
                  {site.routes.map((r) => (
                    <li key={r.path} className="flex items-center justify-between gap-3 px-3 py-2">
                      <span className="font-mono text-xs text-fg">{r.path}</span>
                      <span className="break-all text-right font-mono text-xs text-fg-secondary">{r.upstream === "console" ? t("sites.upstream.console") : r.upstream}</span>
                    </li>
                  ))}
                </ul>
              </section>
              <p className="text-xs text-fg-tertiary">{t("sites.applyHint")}</p>
              <AppLink to="/governance/audit" search={{ target: "site:" + name }} className="text-sm text-accent-fg hover:underline">
                {t("sites.auditLink")}
              </AppLink>
              <div className="flex items-center justify-between gap-3 border-t border-line-subtle pt-4">
                <Button icon={<Pencil aria-hidden className="size-3.5" />} unavailableReason={editReason} onClick={() => setEditing(true)}>
                  {t("sites.edit")}
                </Button>
                <ActionButton op="gateway.site.delete" subject={name} variant="danger" icon={<Trash2 aria-hidden className="size-3.5" />} question={t("sites.deleteQuestion", { name })} onRun={() => void remove()}>
                  {t("sites.delete")}
                </ActionButton>
              </div>
              {editing ? (
                <SiteDialog
                  site={site}
                  onClose={() => setEditing(false)}
                  onDone={() => {
                    setEditing(false);
                  }}
                />
              ) : null}
            </>
          );
        }}
      </ResourceView>
    </InspectorContent>
  );
}
