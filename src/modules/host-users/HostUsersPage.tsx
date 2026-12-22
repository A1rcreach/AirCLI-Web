import { useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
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
import { useHostQuery, queryKeys, queryMatchers, useActionMutation } from "../../api";
import { useSources } from "../../app/sources-context";
import { describeCause, useAvailability } from "../../access";
import type { HostUser } from "./source";

/** /hosts/$hostId/users：该节点现场用户，资格字段来自 host_user.list。停用用户不显示可授 sudo。 */
export function HostUsersPage() {
  const i18n = useI18n();
  const { t } = i18n;
  const source = useSources().hostUsers;
  const users = useHostQuery((n) => queryKeys.host.users.list(n), (signal) => source.list(signal));
  const createAvail = useAvailability("host_user.create");
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState("human");
  const createUser = useActionMutation({
    mutationFn: () => source.create({ name, kind }),
    success: () => t("hostUsers.created", { name }),
    invalidate: [queryMatchers.hostUsers],
    onSuccess: () => {
      setCreateOpen(false);
      setName("");
      setKind("human");
    },
  });
  const columns: Column<HostUser>[] = [
    { key: "name", header: t("hostUsers.col.name"), priority: "primary", cell: (u) => <span className="font-mono text-sm font-medium text-fg">{u.name}</span> },
    { key: "uid", header: t("hostUsers.col.uid"), priority: "omit", cell: (u) => <span className="font-mono text-xs text-fg-secondary">{u.uid}</span> },
    { key: "kind", header: t("hostUsers.col.kind"), priority: "secondary", cell: (u) => <span className="text-fg-secondary">{u.kind}</span> },
    { key: "shell", header: t("hostUsers.col.shell"), priority: "omit", cell: (u) => <span className="font-mono text-xs text-fg-secondary">{u.shell}</span> },
    {
      key: "state",
      header: t("hostUsers.col.state"),
      priority: "meta",
      cell: (u) => (u.disabled ? <Badge tone="warning">{t("hostUsers.disabled")}</Badge> : <Badge tone="success">{t("hostUsers.enabled")}</Badge>),
    },
    {
      key: "caps",
      header: t("hostUsers.col.caps"),
      priority: "secondary",
      cell: (u) => (
        <span className="flex flex-wrap gap-1">
          {u.manageable ? <Badge>{t("hostUsers.manageable")}</Badge> : <Badge tone="neutral">{u.deny || t("hostUsers.unmanaged")}</Badge>}
          {u.can_sudo && !u.disabled ? <Badge tone="success">{t("hostUsers.canSudo")}</Badge> : null}
          {u.can_keys ? <Badge>{t("hostUsers.canKeys")}</Badge> : null}
        </span>
      ),
    },
    {
      key: "actions",
      header: t("hostUsers.col.actions"),
      priority: "meta",
      cell: (u) =>
        u.manageable ? (
          <span className="flex flex-wrap gap-1">
            {u.can_shell ? (
              u.disabled ? (
                <ActionButton op="host_user.enable" resource={u.name} size="sm" onRun={() => void source.enable(u.name).then(() => users.reload())}>
                  {t("hostUsers.enable")}
                </ActionButton>
              ) : (
                <ActionButton op="host_user.disable" resource={u.name} size="sm" onRun={() => void source.disable(u.name).then(() => users.reload())}>
                  {t("hostUsers.disable")}
                </ActionButton>
              )
            ) : null}
            {u.can_sudo ? (
              <ActionButton op="host_user.sudo.grant" resource={u.name} size="sm" onRun={() => void source.grantSudo(u.name).then(() => users.reload())}>
                {t("hostUsers.grantSudo")}
              </ActionButton>
            ) : null}
            <ActionButton op="host_user.sudo.revoke" resource={u.name} size="sm" onRun={() => void source.revokeSudo(u.name).then(() => users.reload())}>
              {t("hostUsers.revokeSudo")}
            </ActionButton>
            <ActionButton op="host_user.delete" resource={u.name} size="sm" onRun={() => void source.remove(u.name).then(() => users.reload())}>
              {t("common.delete")}
            </ActionButton>
          </span>
        ) : (
          <span className="text-xs text-fg-tertiary">{u.deny || t("hostUsers.unmanaged")}</span>
        ),
    },
  ];
  const title = t("module.hostUsers");
  return (
    <PageScaffold
      title={title}
      description={t("module.hostUsers.desc")}
      eyebrow={t("nav.host.group.accounts")}
      regionLabel={title}
      actions={
        <>
          <Button size="sm" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={users.reload}>
            {t("common.refresh")}
          </Button>
          <Button variant="primary" size="sm" icon={<Plus aria-hidden className="size-3.5" />} unavailableReason={createAvail.state === "unavailable" ? describeCause(createAvail.cause, i18n) : undefined} onClick={() => setCreateOpen(true)}>
            {t("hostUsers.create")}
          </Button>
        </>
      }
    >
      <ResourceView resource={users} skeleton={<TableSkeleton rows={6} columns={5} label={t("common.loading")} />}>
        {(all) => <DataTable label={title} columns={columns} rows={all} rowKey={(u) => u.name} empty={t("hostUsers.empty")} />}
      </ResourceView>
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent
          title={t("hostUsers.create")}
          footer={
            <>
              <Button variant="ghost" onClick={() => setCreateOpen(false)}>
                {t("common.cancel")}
              </Button>
              <ActionButton op="host_user.create" resource={name} variant="primary" blocked={name ? undefined : t("hostUsers.needName")} onRun={() => void createUser.run()}>
                {t("hostUsers.create")}
              </ActionButton>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <TextField label={t("hostUsers.col.name")} mono value={name} onChange={(e) => setName(e.target.value.trim())} />
            <Select label={t("hostUsers.col.kind")} value={kind} onValueChange={setKind} options={[{ value: "human", label: "human" }, { value: "bot", label: "bot" }, { value: "system", label: "system" }]} />
          </div>
        </DialogContent>
      </Dialog>
    </PageScaffold>
  );
}
