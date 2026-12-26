import { useState, type ReactNode } from "react";
import { Lock, RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";

import { Button } from "../../components/base/Button";
import { Badge } from "../../components/base/Badge";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ResourceView } from "../../domain-ui/composite/ResourceView";
import { ListDetailContext } from "../../components/composite/list-detail";
import { useDomainQuery, queryKeys } from "../../api";
import { useSources } from "../../ports";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { Time } from "../../domain-ui/composite/Time";
import { useNavigation } from "../../navigation";
import { TemplateNotice } from "./TemplateNotice";
import { IdentityScaffold } from "./IdentityScaffold";
import type { Role } from "./source";

/** /governance/identity/roles：角色表（access.show）。admin 锁死（锁定模板、没有版本），member 有预置模板，其余是自定义角色。 */
export function RolesView({ detail }: { detail: ReactNode }) {
  const { t } = useI18n();
  const now = useNow();
  const source = useSources().identity;
  const { navigate } = useNavigation();
  const roles = useDomainQuery(queryKeys.hub.identity.roles, (signal) => source.roles(signal));
  const [selected, setSelected] = useState<string | null>(null);
  const columns: Column<Role>[] = [
    {
      key: "name",
      header: t("identity.col.role"),
      priority: "primary",
      cell: (r) => (
        <span className="flex items-center gap-1.5 font-mono text-sm font-medium text-fg">
          {r.version === 0 ? <Lock aria-label={t("identity.role.locked")} className="size-3.5 text-fg-tertiary" /> : null}
          {r.name}
        </span>
      ),
    },
    { key: "kind", header: t("identity.col.kind"), priority: "meta", cell: (r) => <Badge tone={r.builtin ? "accent" : "neutral"}>{t(r.builtin ? "identity.role.builtin" : "identity.role.custom")}</Badge> },
    { key: "version", header: t("identity.col.version"), priority: "meta", cell: (r) => <span className="font-mono text-xs text-fg-secondary">{r.version ? "v" + r.version : "—"}</span> },
    { key: "note", header: t("identity.create.note"), priority: "secondary", cell: (r) => <span className="text-fg-secondary">{r.note || "—"}</span> },
    { key: "created", header: t("identity.col.created"), priority: "omit", cell: (r) => <span className="whitespace-nowrap font-mono text-xs text-fg-tertiary">{r.createdBy ? r.createdBy + " · " : ""}<Time ts={unixSeconds(r.createdAt)} now={now} /></span> },
  ];
  return (
    <ListDetailContext.Provider value={{ reload: roles.reload, setSelected }}>
      <IdentityScaffold
        section="roles"
        actions={
          <Button icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={roles.reload}>
            {t("common.refresh")}
          </Button>
        }
      >
        <TemplateNotice placement="roles" />
        <p className="mb-3 text-sm text-fg-tertiary">{t("identity.roles.desc")}</p>
        <ResourceView resource={roles}>
          {(all) => (
            <DataTable
              label={t("identity.roles")}
              columns={columns}
              rows={all}
              rowKey={(r) => r.name}
              selectedKey={selected}
              onSelect={(r) => void navigate({ to: "/governance/identity/roles/$role", params: { role: r.name } })}
              empty={t("identity.roles.empty")}
            />
          )}
        </ResourceView>
      </IdentityScaffold>
      {detail}
    </ListDetailContext.Provider>
  );
}
