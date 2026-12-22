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
import type { HostSSHKey } from "./source";

/** /hosts/$hostId/ssh：点名用户后列出密钥。空用户拒绝；资格问 CanKeys。 */
export function HostSSHPage() {
  const i18n = useI18n();
  const { t } = i18n;
  const source = useSources().hostSSH;
  const users = useSources().hostUsers;
  const userList = useHostQuery((n) => queryKeys.host.users.list(n), (signal) => users.list(signal));
  const keyed = (userList.data ?? []).filter((u) => u.can_keys);
  const [user, setUser] = useState("");
  const keys = useHostQuery((n) => queryKeys.host.ssh.list(n, user), (signal) => (user ? source.list(user, signal) : Promise.resolve([])), { enabled: Boolean(user) });
  const addAvail = useAvailability("sshkey.add", user || undefined);
  const [addOpen, setAddOpen] = useState(false);
  const [publicKey, setPublicKey] = useState("");
  const [label, setLabel] = useState("");
  const addKey = useActionMutation({
    mutationFn: () => source.add(user, publicKey, label),
    success: () => t("hostSsh.added"),
    invalidate: [queryMatchers.hostSsh],
    onSuccess: () => {
      setAddOpen(false);
      setPublicKey("");
      setLabel("");
    },
  });
  const columns: Column<HostSSHKey>[] = [
    { key: "name", header: t("hostSsh.col.name"), priority: "primary", cell: (k) => <span className="font-mono text-sm text-fg">{k.name || k.fingerprint}</span> },
    { key: "type", header: t("hostSsh.col.type"), priority: "omit", cell: (k) => <span className="font-mono text-xs text-fg-secondary">{k.type}</span> },
    { key: "fingerprint", header: t("hostSsh.col.fingerprint"), priority: "secondary", cell: (k) => <span className="font-mono text-xs text-fg-secondary">{k.fingerprint}</span> },
    { key: "status", header: t("hostSsh.col.status"), priority: "meta", cell: (k) => <Badge>{k.status}</Badge> },
    {
      key: "actions",
      header: t("hostSsh.col.actions"),
      priority: "meta",
      cell: (k) => (
        <ActionButton op="sshkey.revoke" resource={user} size="sm" onRun={() => void source.revoke(user, k.fingerprint).then(() => keys.reload())}>
          {t("hostSsh.revoke")}
        </ActionButton>
      ),
    },
  ];
  const title = t("module.hostSsh");
  return (
    <PageScaffold
      title={title}
      description={t("module.hostSsh.desc")}
      eyebrow={t("nav.host.group.accounts")}
      regionLabel={title}
      actions={
        <>
          <Button size="sm" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={keys.reload} unavailableReason={user ? undefined : t("hostSsh.needUser")}>
            {t("common.refresh")}
          </Button>
          <Button variant="primary" size="sm" icon={<Plus aria-hidden className="size-3.5" />} unavailableReason={!user ? t("hostSsh.needUser") : addAvail.state === "unavailable" ? describeCause(addAvail.cause, i18n) : undefined} onClick={() => setAddOpen(true)}>
            {t("hostSsh.add")}
          </Button>
        </>
      }
    >
      <div className="mb-4 max-w-sm">
        <Select
          label={t("hostSsh.user")}
          value={user}
          onValueChange={setUser}
          placeholder={t("hostSsh.needUser")}
          options={keyed.map((u) => ({ value: u.name, label: u.name }))}
        />
      </div>
      {user ? (
        <ResourceView resource={keys} skeleton={<TableSkeleton rows={4} columns={4} label={t("common.loading")} />}>
          {(all) => <DataTable label={title} columns={columns} rows={all} rowKey={(k) => k.fingerprint} empty={t("hostSsh.empty")} />}
        </ResourceView>
      ) : (
        <p className="text-sm text-fg-tertiary">{t("hostSsh.needUser")}</p>
      )}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent
          title={t("hostSsh.add")}
          footer={
            <>
              <Button variant="ghost" onClick={() => setAddOpen(false)}>
                {t("common.cancel")}
              </Button>
              <ActionButton op="sshkey.add" resource={user} variant="primary" blocked={publicKey ? undefined : t("hostSsh.needKey")} onRun={() => void addKey.run()}>
                {t("hostSsh.add")}
              </ActionButton>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <TextField label={t("hostSsh.col.name")} value={label} onChange={(e) => setLabel(e.target.value)} />
            <TextField label={t("hostSsh.publicKey")} mono value={publicKey} onChange={(e) => setPublicKey(e.target.value.trim())} />
          </div>
        </DialogContent>
      </Dialog>
    </PageScaffold>
  );
}
