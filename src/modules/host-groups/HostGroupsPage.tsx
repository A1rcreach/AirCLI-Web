import { useState } from "react";
import { Plus, RefreshCw, UserMinus, UserPlus, UsersRound } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { Button } from "../../components/base/Button";
import { Badge } from "../../components/base/Badge";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Select } from "../../components/base/Select";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../components/composite/ActionButton";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ResourceView } from "../../components/composite/ResourceView";
import { TableSkeleton } from "../../primitive/loading";
import { queryKeys, useActionMutation, useHostQuery } from "../../api";
import { useNodeScope } from "../../node-scope";
import { useSources } from "../../app/sources-context";
import { describeCause, useAvailability } from "../../access";
import { useHostUsersList } from "../host-users/public";
import type { HostGroup } from "./source";

/** /hosts/$hostId/groups：该节点现场用户组。sudo 与 ops 组只读；成员变更要求组 Manageable，所有写操作统一经 useActionMutation 收口。 */
export function HostGroupsPage() {
  const i18n = useI18n();
  const { t } = i18n;
  const source = useSources().hostGroups;
  const { nodeId } = useNodeScope();
  const groups = useHostQuery((n) => queryKeys.host.groups.list(n), (signal) => source.list(signal));
  const listUsersAvail = useAvailability("host_user.list");
  const canListUsers = listUsersAvail.state === "available";
  const users = useHostUsersList(canListUsers);
  const createAvail = useAvailability("group.create");

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [memberGroup, setMemberGroup] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState("");

  const createGroup = useActionMutation({
    mutationFn: (groupName: string) => source.create(groupName),
    success: (_data, groupName) => t("hostGroups.created", { name: groupName }),
    invalidate: [queryKeys.host.groups.all(nodeId)],
    onSuccess: () => {
      setCreateOpen(false);
      setName("");
    },
  });

  const deleteGroup = useActionMutation({
    mutationFn: (groupName: string) => source.remove(groupName),
    success: (_data, groupName) => t("hostGroups.deleted", { name: groupName }),
    invalidate: [queryKeys.host.groups.all(nodeId), queryKeys.host.users.all(nodeId)],
  });

  const addMember = useActionMutation({
    mutationFn: (vars: { group: string; user: string }) => source.addMember(vars.group, vars.user),
    success: (_data, vars) => t("hostGroups.memberAdded", { name: vars.user, group: vars.group }),
    invalidate: [queryKeys.host.groups.all(nodeId), queryKeys.host.users.all(nodeId)],
    onSuccess: () => setSelectedUser(""),
  });

  const removeMember = useActionMutation({
    mutationFn: (vars: { group: string; user: string }) => source.removeMember(vars.group, vars.user),
    success: (_data, vars) => t("hostGroups.memberRemoved", { name: vars.user, group: vars.group }),
    invalidate: [queryKeys.host.groups.all(nodeId), queryKeys.host.users.all(nodeId)],
  });

  const activeGroup = memberGroup ? (groups.data ?? []).find((g) => g.name === memberGroup) ?? null : null;
  const activeMembers = activeGroup?.members ?? [];
  const memberSet = new Set(activeMembers);
  const addableUsers = (users.data ?? []).filter((u) => u.can_join_group && !memberSet.has(u.name));
  const chosenUser = addableUsers.some((u) => u.name === selectedUser) ? selectedUser : "";

  const columns: Column<HostGroup>[] = [
    {
      key: "name",
      header: t("hostGroups.col.name"),
      priority: "primary",
      cell: (g) => <span className="font-mono text-sm font-medium text-fg">{g.name}</span>,
    },
    {
      key: "gid",
      header: t("hostGroups.col.gid"),
      priority: "omit",
      cell: (g) => <span className="font-mono text-xs text-fg-secondary">{g.gid}</span>,
    },
    {
      key: "members",
      header: t("hostGroups.col.members"),
      priority: "secondary",
      cell: (g) =>
        g.members.length > 0 ? (
          <span className="flex flex-wrap gap-1">
            {g.members.map((m) => (
              <Badge key={m} mono tone="neutral">
                {m}
              </Badge>
            ))}
          </span>
        ) : (
          <span className="text-fg-tertiary">—</span>
        ),
    },
    {
      key: "manageable",
      header: t("hostGroups.col.manageable"),
      priority: "meta",
      cell: (g) => (g.manageable ? <Badge>{t("hostGroups.manageable")}</Badge> : <Badge tone="neutral">{t("hostGroups.readonly")}</Badge>),
    },
    {
      key: "actions",
      header: t("hostGroups.col.actions"),
      priority: "meta",
      cell: (g) =>
        g.manageable ? (
          <span className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              icon={<UsersRound aria-hidden className="size-3.5" />}
              onClick={() => {
                setMemberGroup(g.name);
                setSelectedUser("");
              }}
            >
              {t("hostGroups.manageMembers")}
            </Button>
            <ActionButton op="group.delete" resource={g.name} size="sm" variant="danger" onRun={() => void deleteGroup.run(g.name)}>
              {t("common.delete")}
            </ActionButton>
          </span>
        ) : null,
    },
  ];

  return (
    <PageScaffold
      title={t("module.hostGroups")}
      description={t("module.hostGroups.desc")}
      regionLabel={t("module.hostGroups")}
      actions={
        <>
          <Button variant="ghost" size="sm" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={() => void groups.reload()}>
            {t("common.refresh")}
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<Plus aria-hidden className="size-3.5" />}
            unavailableReason={createAvail.state === "unavailable" ? describeCause(createAvail.cause, i18n) : createAvail.state === "pending" ? t("access.pending") : undefined}
            onClick={() => setCreateOpen(true)}
          >
            {t("hostGroups.create")}
          </Button>
        </>
      }
    >
      <ResourceView resource={groups} skeleton={<TableSkeleton rows={5} />}>
        {(list) =>
          list.length === 0 ? (
            <p className="py-10 text-center text-sm text-fg-tertiary">{t("hostGroups.empty")}</p>
          ) : (
            <DataTable label={t("module.hostGroups")} columns={columns} rows={list} rowKey={(g) => g.name} />
          )
        }
      </ResourceView>

      {/* Create group dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent
          title={t("hostGroups.create")}
          footer={
            <>
              <Button variant="ghost" onClick={() => setCreateOpen(false)}>
                {t("common.cancel")}
              </Button>
              <ActionButton
                op="group.create"
                resource={name.trim()}
                variant="primary"
                blocked={name.trim() ? undefined : t("hostGroups.needName")}
                onRun={() => void createGroup.run(name.trim())}
              >
                {t("hostGroups.create")}
              </ActionButton>
            </>
          }
        >
          <TextField label={t("hostGroups.col.name")} mono value={name} onChange={(e) => setName(e.target.value)} />
        </DialogContent>
      </Dialog>

      {/* Manage members dialog: Current members list + Add member Select */}
      <Dialog
        open={memberGroup !== null}
        onOpenChange={(open) => {
          if (!open) {
            setMemberGroup(null);
            setSelectedUser("");
          }
        }}
      >
        <DialogContent
          title={memberGroup ? t("hostGroups.membersTitle", { group: memberGroup }) : t("hostGroups.manageMembers")}
          footer={
            <Button variant="secondary" onClick={() => setMemberGroup(null)}>
              {t("common.close")}
            </Button>
          }
        >
          <div className="flex flex-col gap-5">
            <section aria-label={t("hostGroups.currentMembers")}>
              <h4 className="type-overline mb-2">{t("hostGroups.currentMembers")}</h4>
              {activeMembers.length > 0 ? (
                <div className="divide-y divide-line-subtle rounded-lg border border-line-subtle">
                  {activeMembers.map((m) => (
                    <div key={m} className="flex items-center justify-between gap-2 px-3 py-2">
                      <span className="font-mono text-sm text-fg">{m}</span>
                      {memberGroup ? (
                        <ActionButton
                          op="group.member.remove"
                          resource={memberGroup}
                          subject={m}
                          size="sm"
                          variant="ghost"
                          icon={<UserMinus aria-hidden className="size-3.5" />}
                          onRun={() => void removeMember.run({ group: memberGroup, user: m })}
                        >
                          {t("hostGroups.removeMember", { name: m })}
                        </ActionButton>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-fg-tertiary">{t("hostGroups.noMembers")}</p>
              )}
            </section>

            <section aria-label={t("hostGroups.addMember")} className="border-t border-line-subtle pt-4">
              <h4 className="type-overline mb-2">{t("hostGroups.addMember")}</h4>
              {canListUsers ? (
                <div className="flex flex-col gap-2.5 narrow:flex-row narrow:items-end">
                  <div className="min-w-0 flex-1">
                    <Select
                      label={t("hostGroups.selectUser")}
                      placeholder={t("hostGroups.selectPlaceholder")}
                      value={chosenUser}
                      onValueChange={setSelectedUser}
                      disabled={addableUsers.length === 0}
                      options={addableUsers.map((u) => ({ value: u.name, label: u.name }))}
                    />
                  </div>
                  {memberGroup ? (
                    <ActionButton
                      op="group.member.add"
                      resource={memberGroup}
                      variant="primary"
                      icon={<UserPlus aria-hidden className="size-3.5" />}
                      blocked={chosenUser ? undefined : t("hostGroups.needMember")}
                      onRun={() => {
                        if (chosenUser) void addMember.run({ group: memberGroup, user: chosenUser });
                      }}
                    >
                      {t("hostGroups.addMember")}
                    </ActionButton>
                  ) : null}
                </div>
              ) : (
                <p className="text-xs text-fg-tertiary">{t("hostGroups.noUserListPermission")}</p>
              )}
            </section>
          </div>
        </DialogContent>
      </Dialog>
    </PageScaffold>
  );
}
