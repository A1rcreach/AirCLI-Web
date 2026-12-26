import type { ReactNode } from "react";
import { Award } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { useDomainQuery, queryKeys } from "../../api";
import { useSources } from "../../ports";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { useNavigation } from "../../navigation";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ListDetailContext } from "../../components/composite/list-detail";
import { EmptyState } from "../../components/composite/EmptyState";
import { ResourceView } from "../../domain-ui/composite/ResourceView";
import { Time } from "../../domain-ui/composite/Time";
import { Badge } from "../../components/base/Badge";
import { TableSkeleton } from "../../components/base/Skeleton";
import { IdentityScaffold } from "./IdentityScaffold";
import type { RemoteCert } from "./source";

/** /identity/credentials：远程 CLI 证书（cert.remote_cli.list）。 */
export function CredentialsView({ selected, detail }: { selected?: string; detail?: ReactNode }) {
  const { t } = useI18n();
  const source = useSources().identity;
  const { navigate } = useNavigation();
  const now = useNow();
  const certs = useDomainQuery(queryKeys.hub.identity.remoteCerts, (signal) => source.remoteCerts(signal));

  const columns: Column<RemoteCert>[] = [
    { key: "name", header: t("identity.remote.name"), cell: (r) => <span className="font-mono font-medium">{r.name}</span> },
    { key: "generation", header: t("identity.remote.generation"), cell: (r) => <span className="font-mono text-xs">{r.generation}</span> },
    {
      key: "status",
      header: t("cert.col.status"),
      cell: (r) =>
        r.revokedAt ? (
          <Badge tone="danger">{t("identity.remote.revoked")}</Badge>
        ) : r.notAfter && r.notAfter < now ? (
          <Badge tone="warning">{t("cert.expired")}</Badge>
        ) : (
          <Badge tone="success">{t("cert.valid")}</Badge>
        ),
    },
    { key: "notAfter", header: t("cert.col.notAfter"), cell: (r) => <Time ts={unixSeconds(r.notAfter)} now={now} /> },
  ];

  return (
    <ListDetailContext.Provider value={{ reload: certs.reload, setSelected: () => undefined }}>
      <IdentityScaffold section="credentials">
        <div className="flex flex-col gap-4">
          <p className="text-sm text-fg-secondary">{t("identity.credentials.remote.desc")}</p>
          <ResourceView resource={certs} skeleton={<TableSkeleton rows={5} columns={4} />}>
            {(state) =>
              !state.configured ? (
                <EmptyState icon={<Award aria-hidden className="size-5" />} title={t("cert.linkCa.unconfiguredTitle")} description={t("cert.linkCa.unconfiguredDesc")} />
              ) : state.certs.length === 0 ? (
                <EmptyState icon={<Award aria-hidden className="size-5" />} title={t("identity.remote.empty")} description={t("identity.credentials.remote.desc")} />
              ) : (
                <DataTable
                  label={t("identity.credentials.remote")}
                  columns={columns}
                  rows={state.certs}
                  rowKey={(r) => r.name}
                  selectedKey={selected}
                  onSelect={(r) => void navigate({ to: "/governance/identity/credentials/$kind/$id", params: { kind: "remote", id: r.name } })}
                  empty={t("identity.remote.empty")}
                />
              )
            }
          </ResourceView>
        </div>
        {detail}
      </IdentityScaffold>
    </ListDetailContext.Provider>
  );
}
