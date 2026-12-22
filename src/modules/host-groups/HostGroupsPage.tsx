import { useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { Button } from "../../components/base/Button";
import { Badge } from "../../components/base/Badge";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../components/composite/ActionButton";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ResourceView } from "../../components/composite/ResourceView";
import { TableSkeleton } from "../../primitive/loading";
import { useHostQuery, queryKeys, queryMatchers, useActionMutation } from "../../api";
import { useSources } from "../../app/sources-context";
import { describeCause, useAvailability } from "../../access";
import type { HostGroup } from "./source";

/** /hosts/$hostId/groups：该节点现场组。sudo 与 ops 组只读；成员变更要求组 Manageable。 */
export function HostGroupsPage() {
  const i18n = useI18n();
  const { t } = i18n;
  const source = useSources().hostGroups;
  const users = useSources().hostUsers;
  const groups = useHostQuery((n) => queryKeys.host.groups.list(n), (signal) => source.list(signal));
  const userList = useHostQuery((n) => queryKeys.host.users.list(n), (signal) => users.list(signal));
  const createAvail = useAvailability("group.create");
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [memberGroup, setMemberGroup] = useState<string | null>(null);
  const [member, setMember] = useState("");
  const createGroup = useActionMutation({
    mutationFn: () => source.create(name),
    success: () => t("hostGroups.created", { name }),
    invalidate: [queryMatchers.hostGroups],
    onSuccess: () => {
      setCreateOpen(false);
      setName("");
    },
  });
  const joinable = (userList.data ?? []).filter((u) => u.can_join_group);
  const columns: Column<HostGroup>[] = [
    { key: "name", header: t("hostGroups.col.name"), priority: "primary", cell: (g) => <span className="font-mono text-sm font-medium text-fg">{g.name}</span> },
    { key: "gid", header: t("hostGroups.col.gid"), priority: "omit", cell: (g) => <span className="font-mono text-xs text-fg-secondary">{g.gid}</span> },
    { key: "members", header: t("hostGroups.col.members"), priority: "secondary", cell: (g) => <span className="font-mono text-xs text-fg-secondary">{g.members.join(", ") || "—"}</span> },
    {
      key: "manageable",
      header: t("hostGroups.col.manageable"),
      priority: "meta",
      cell: (g) => (g.manageable ? <Badge tone="success">{t("hostGroups.manageable")}</Badge> : <Badge>{t("hostGroups.readonly")}</Badge>),
    },
    {
      key: "actions",
      header: t("hostGroups.col.actions"),
      priority: "meta",
      cell: (g) =>
        g.manageable ? (
          <span className="flex flex-wrap gap-1">
            <ActionButton op="group.member.add" resource={g.name} size="sm" onRun={() => { setMemberGroup(g.name); setMember(""); }}>
              {t("hostGroups.addMember")}
            </ActionButton>
            <ActionButton op="group.delete" resource={g.name} size="sm" onRun={() => void source.remove(g.name).then(() => groups.reload())}>
              {t("common.delete")}
            </ActionButton>
          </span>
        ) : (
          <span className="text-xs text-fg-tertiary">{t("hostGroups.readonly")}</span>
        ),
    },
  ];
  const title = t("module.hostGroups");
  return (
    <PageScaffold
      title={title}
      description={t("module.hostGroups.desc")}
      eyebrow={t("nav.host.group.accounts")}
      regionLabel={title}
      actions={
        <>
          <Button size="sm" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={groups.reload}>
            {t("common.refresh")}
          </Button>
          <Button variant="primary" size="sm" icon={<Plus aria-hidden className="size-3.5" />} unavailableReason={createAvail.state === "unavailable" ? describeCause(createAvail.cause, i18n) : undefined} onClick={() => setCreateOpen(true)}>
            {t("hostGroups.create")}
          </Button>
        </>
      }
    >
      <ResourceView resource={groups} skeleton={<TableSkeleton rows={6} columns={4} label={t("common.loading")} />}>
        {(all) => <DataTable label={title} columns={columns} rows={all} rowKey={(g) => g.name} empty={t("hostGroups.empty")} />}
      </ResourceView>
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent
          title={t("hostGroups.create")}
          footer={
            <>
              <Button variant="ghost" onClick={() => setCreateOpen(false)}>
                {t("common.cancel")}
              </Button>
              <ActionButton op="group.create" resource={name} variant="primary" blocked={name ? undefined : t("hostGroups.needName")} onRun={() => void createGroup.run()}>
                {t("hostGroups.create")}
              </ActionButton>
            </>
          }
        >
          <TextField label={t("hostGroups.col.name")} mono value={name} onChange={(e) => setName(e.target.value.trim())} />
        </DialogContent>
      </Dialog>
      <Dialog open={memberGroup !== null} onOpenChange={(open) => { if (!open) setMemberGroup(null); }}>
        <DialogContent
          title={t("hostGroups.addMember")}
          footer={
            <>
              <Button variant="ghost" onClick={() => setMemberGroup(null)}>
                {t("common.cancel")}
              </Button>
              {memberGroup && member ? (
                <ActionButton op="group.member.add" resource={memberGroup} variant="primary" onRun={() => void source.addMember(memberGroup, member).then(() => { setMemberGroup(null); groups.reload(); })}>
                  {t("hostGroups.addMember")}
                </ActionButton>
              ) : (
                <Button variant="primary" unavailableReason={t("hostGroups.needMember")}>
                  {t("hostGroups.addMember")}
                </Button>
              )}
            </>
          }
        >
          <div className="flex flex-col gap-2">
            {joinable.map((u) => (
              <Button key={u.name} variant={member === u.name ? "primary" : "secondary"} onClick={() => setMember(u.name)}>
                {u.name}
              </Button>
            ))}
            {memberGroup
              ? (groups.data ?? [])
                  .find((g) => g.name === memberGroup)
                  ?.members.map((m) => (
                    <ActionButton key={m} op="group.member.remove" resource={memberGroup} size="sm" onRun={() => void source.removeMember(memberGroup, m).then(() => groups.reload())}>
                      {t("hostGroups.removeMember", { name: m })}
                    </ActionButton>
                  ))
              : null}
          </div>
        </DialogContent>
      </Dialog>
    </PageScaffold>
  );
}
