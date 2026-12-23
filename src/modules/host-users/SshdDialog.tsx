import { useState } from "react";
import { RefreshCw, Shield } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../components/composite/ActionButton";
import { ResourceView } from "../../components/composite/ResourceView";
import { TableSkeleton } from "../../primitive/loading";
import { queryKeys, useActionMutation, useHostQuery } from "../../api";
import { useNodeScope } from "../../node-scope";
import { useSources } from "../../app/sources-context";
import { sortedSshdEntries } from "./model";

export function SshdDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useI18n();
  const source = useSources().sshd;
  const { nodeId } = useNodeScope();
  const sshd = useHostQuery((n) => queryKeys.host.sshd(n), (signal) => source.show(signal), { enabled: open });
  const [editKey, setEditKey] = useState("");
  const [editValue, setEditValue] = useState("");

  const updateSshd = useActionMutation({
    mutationFn: (vars: { key: string; value: string }) => source.set(vars),
    success: (_data, vars) => t("hostUsers.sshd.updated", { key: vars.key }),
    invalidate: [queryKeys.host.sshd(nodeId)],
    onSuccess: () => {
      setEditKey("");
      setEditValue("");
    },
  });

  const entries = sshd.data ? sortedSshdEntries(sshd.data) : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t("hostUsers.sshd.title")}
        description={t("hostUsers.sshd.desc")}
        width="lg"
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <Button variant="ghost" size="sm" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={() => void sshd.reload()}>
              {t("common.refresh")}
            </Button>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              {t("common.close")}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-5">
          <ResourceView resource={sshd} skeleton={<TableSkeleton rows={4} />}>
            {() =>
              entries.length === 0 ? (
                <p className="py-6 text-center text-sm text-fg-tertiary">{t("hostUsers.sshd.empty")}</p>
              ) : (
                <div className="divide-y divide-line-subtle rounded-lg border border-line-subtle">
                {entries.map((entry) => (
                  <div key={entry.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-3.5 py-2.5 text-sm">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-mono text-xs font-medium text-fg">{entry.key}</span>
                      {entry.managed ? (
                        <Badge tone="accent">
                          <Shield aria-hidden className="size-3" />
                          {t("hostUsers.sshd.managed")}
                        </Badge>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <code className="font-mono text-xs text-fg-secondary">{entry.value || "—"}</code>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditKey(entry.key);
                          setEditValue(entry.value);
                        }}
                      >
                        {t("hostUsers.sshd.edit")}
                      </Button>
                    </div>
                  </div>
                ))}
                </div>
              )
            }
          </ResourceView>

          <div className="border-t border-line-subtle pt-4">
            <p className="mb-3 text-xs font-medium text-fg-secondary">{t("hostUsers.sshd.editTitle")}</p>
            <div className="grid grid-cols-1 gap-3 narrow:grid-cols-2">
              <TextField
                label={t("hostUsers.sshd.col.key")}
                mono
                value={editKey}
                onChange={(e) => setEditKey(e.target.value)}
                placeholder="PasswordAuthentication"
              />
              <TextField
                label={t("hostUsers.sshd.col.value")}
                mono
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                placeholder="no"
              />
            </div>
            <div className="mt-3 flex justify-end">
              <ActionButton
                op="sshd.set"
                variant="primary"
                size="sm"
                blocked={editKey.trim() && editValue.trim() ? undefined : t("hostUsers.sshd.needKeyValue")}
                onRun={() => void updateSshd.run({ key: editKey.trim(), value: editValue.trim() })}
              >
                {t("hostUsers.sshd.apply")}
              </ActionButton>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
