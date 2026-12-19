import { useI18n } from "../../i18n/i18n-context";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { HashText } from "../../components/composite/HashText";
import { AppLink, useCurrentHostId } from "../../routing";
import type { PlacedCert } from "./source";

/** 上次通过的配置里每张证书落在哪、叶子指纹是什么，以及再前一次的落位（回滚用）。 */
export function PlacedCerts({ certs }: { certs: readonly PlacedCert[] }) {
  const { t } = useI18n();
  const hostId = useCurrentHostId();
  const columns: Column<PlacedCert>[] = [
    {
      key: "name",
      header: t("sites.col.cert"),
      cell: (c) => (
        <AppLink to="/hosts/$hostId/sites/certificates/$name" params={{ hostId, name: c.name }} className="font-mono text-sm text-accent-fg hover:underline">
          {c.name}
        </AppLink>
      ),
    },
    { key: "target", header: t("sites.col.target"), cell: (c) => <span className="break-all font-mono text-xs text-fg-secondary">{c.target}</span> },
    { key: "fp", header: t("cert.fingerprint"), cell: (c) => <HashText value={c.fingerprint} size={16} /> },
    { key: "prev", header: t("sites.col.previous"), cell: (c) => (c.previousTarget ? <HashText value={c.previousFingerprint} size={16} /> : <span className="text-fg-tertiary">—</span>) },
  ];
  return <DataTable label={t("sites.placed")} columns={columns} rows={certs} rowKey={(c) => c.name} empty={t("sites.placed.empty")} />;
}
