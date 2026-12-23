import { useState } from "react";
import { ChevronRight, Plus, RefreshCw, Shield } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { Button } from "../../components/base/Button";
import { Badge } from "../../components/base/Badge";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { TextField } from "../../components/base/TextField";
import { Select } from "../../components/base/Select";
import { ActionButton } from "../../components/composite/ActionButton";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ResourceView } from "../../components/composite/ResourceView";
import { TableSkeleton } from "../../primitive/loading";
import { queryKeys, useActionMutation, useHostQuery } from "../../api";
import { useNodeScope } from "../../node-scope";
import { useSources } from "../../app/sources-context";
import { describeCause, useAvailability } from "../../access";
import { buildHostPath, useCurrentHostId, useNavigation } from "../../routing";
import { HOST_USER_KINDS, hostUserKindKey, type HostUserKind } from "./model";
import { SshdDialog } from "./SshdDialog";
import type { HostUser } from "./source";

/** /hosts/$hostId/users：该节点现场主机用户列表；点击用户进入单用户详情页管理状态、sudo 与 SSH 密钥。 */
export function HostUsersPage() {
  const i18n = useI18n();
  const { t } = i18n;
  const source = useSources().hostUsers;
  const hostId = useCurrentHostId();
  const { nodeId } = useNodeScope();
  const { navigatePath } = useNavigation();
  const users = useHostQuery((n) => queryKeys.host.users.list(n), (signal) => source.list(signal));
  const createAvail = useAvailability("host_user.create");
  const sshdAvail = useAvailability("sshd.show");

  const [createOpen, setCreateOpen] = useState(false);
  const [sshdOpen, setSshdOpen] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<HostUserKind>("human");

  const createUser = useActionMutation({
    mutationFn: (vars: { name: string; kind: HostUserKind }) => source.create(vars),
    success: (_data, vars) => t("hostUsers.created", { name: vars.name }),
    invalidate: [queryKeys.host.users.all(nodeId)],
    onSuccess: () => {
      setCreateOpen(false);
      setName("");
      setKind("human");
    },
  });

  const openDetail = (u: HostUser) => {
    navigatePath(buildHostPath(hostId, "/users/" + encodeURIComponent(u.name)));
  };

  const columns: Column<HostUser>[] = [
    {
      key: "name",
      header: t("hostUsers.col.name"),
      priority: "primary",
      cell: (u) => <span className="font-mono text-sm font-medium text-fg">{u.name}</span>,
    },
    {
      key: "uid",
      header: t("hostUsers.col.uid"),
      priority: "omit",
      cell: (u) => <span className="font-mono text-xs text-fg-secondary">{u.uid}</span>,
    },
    {
      key: "kind",
      header: t("hostUsers.col.kind"),
      priority: "secondary",
      cell: (u) => {
        const key = hostUserKindKey(u.kind);
        return <span className="text-fg-secondary">{key ? t(key) : u.kind}</span>;
      },
    },
    {
      key: "shell",
      header: t("hostUsers.col.shell"),
      priority: "omit",
      cell: (u) => <span className="font-mono text-xs text-fg-secondary">{u.shell || "—"}</span>,
    },
    {
      key: "state",
      header: t("hostUsers.col.state"),
      priority: "meta",
      cell: (u) => (
        <span className="flex flex-wrap items-center gap-1.5">
          {u.disabled ? <Badge tone="warning">{t("hostUsers.disabled")}</Badge> : <Badge tone="success">{t("hostUsers.enabled")}</Badge>}
          {u.has_sudo ? <Badge tone="accent">{t("hostUsers.hasSudo")}</Badge> : null}
        </span>
      ),
    },
    {
      key: "caps",
      header: t("hostUsers.col.caps"),
      priority: "secondary",
      cell: (u) => (
        <span className="flex flex-wrap items-center gap-1">
          {u.manageable ? <Badge>{t("hostUsers.manageable")}</Badge> : <Badge tone="neutral">{u.deny || t("hostUsers.unmanaged")}</Badge>}
          {u.can_keys ? <Badge tone="neutral">{t("hostUsers.canKeys")}</Badge> : null}
        </span>
      ),
    },
    {
      key: "open",
      header: "",
      priority: "omit",
      className: "w-8 text-right",
      cell: () => <ChevronRight aria-hidden className="ml-auto size-4 text-fg-tertiary" />,
    },
  ];

  const kindOptions = HOST_USER_KINDS.map((k) => {
    const msgKey = hostUserKindKey(k);
    return { value: k, label: msgKey ? t(msgKey) : k };
  });

  return (
    <PageScaffold
      title={t("module.hostUsers")}
      description={t("module.hostUsers.desc")}
      regionLabel={t("module.hostUsers")}
      actions={
        <>
          <Button
            variant="ghost"
            size="sm"
            icon={<Shield aria-hidden className="size-3.5" />}
            unavailableReason={sshdAvail.state === "unavailable" ? describeCause(sshdAvail.cause, i18n) : sshdAvail.state === "pending" ? t("access.pending") : undefined}
            onClick={() => setSshdOpen(true)}
          >
            {t("hostUsers.sshd.entry")}
          </Button>
          <Button variant="ghost" size="sm" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={() => void users.reload()}>
            {t("common.refresh")}
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<Plus aria-hidden className="size-3.5" />}
            unavailableReason={createAvail.state === "unavailable" ? describeCause(createAvail.cause, i18n) : createAvail.state === "pending" ? t("access.pending") : undefined}
            onClick={() => setCreateOpen(true)}
          >
            {t("hostUsers.create")}
          </Button>
        </>
      }
    >
      <ResourceView resource={users} skeleton={<TableSkeleton rows={6} />}>
        {(list) =>
          list.length === 0 ? (
            <p className="py-10 text-center text-sm text-fg-tertiary">{t("hostUsers.empty")}</p>
          ) : (
            <DataTable
              label={t("module.hostUsers")}
              columns={columns}
              rows={list}
              rowKey={(u) => u.name}
              onSelect={openDetail}
            />
          )
        }
      </ResourceView>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent
          title={t("hostUsers.create")}
          footer={
            <>
              <Button variant="ghost" onClick={() => setCreateOpen(false)}>
                {t("common.cancel")}
              </Button>
              <ActionButton
                op="host_user.create"
                resource={name.trim()}
                variant="primary"
                blocked={name.trim() ? undefined : t("hostUsers.needName")}
                onRun={() => void createUser.run({ name: name.trim(), kind })}
              >
                {t("hostUsers.create")}
              </ActionButton>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <TextField label={t("hostUsers.col.name")} mono value={name} onChange={(e) => setName(e.target.value)} />
            <Select
              label={t("hostUsers.col.kind")}
              value={kind}
              onValueChange={(v) => setKind(v as HostUserKind)}
              options={kindOptions}
            />
          </div>
        </DialogContent>
      </Dialog>

      <SshdDialog open={sshdOpen} onOpenChange={setSshdOpen} />
    </PageScaffold>
  );
}
