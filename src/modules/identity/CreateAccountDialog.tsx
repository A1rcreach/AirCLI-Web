import { useState } from "react";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { TextField } from "../../components/base/TextField";
import { Switch } from "../../components/base/Switch";
import { Button } from "../../components/base/Button";
import { Disclosure } from "../../components/base/Disclosure";
import { ActionButton } from "../../components/composite/ActionButton";
import { ResourceView } from "../../components/composite/ResourceView";
import { useDomainQuery, useActionMutation, queryKeys } from "../../api";
import { useSources } from "../../app/sources-context";
import { useI18n } from "../../i18n/i18n-context";

/** 新建账号：主表单只收名字与角色；本机绑定与备注是可选项，默认收起。密码由本人或管理员之后用 CLI 设置（不经过网页）。 */
export function CreateAccountDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (open: boolean) => void; onDone: (name: string) => void }) {
  const { t } = useI18n();
  const source = useSources().identity;
  const createAccount = useActionMutation({
    mutationFn: () => source.createAccount({ name, roles: picked, host: host || undefined, note: note || undefined }),
    success: () => t("identity.create.done", { name }),
    invalidate: [queryKeys.hub.identity.accounts],
    onSuccess: () => {
      onDone(name);
      setName("");
      setPicked([]);
      setHost("");
      setNote("");
    },
  });
  const roles = useDomainQuery(queryKeys.hub.identity.roles, (signal) => source.roles(signal), { enabled: open });
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [host, setHost] = useState("");
  const [note, setNote] = useState("");
  const submit = async () => {
    await createAccount.run();
  };
  const optionalCount = [host, note].filter(Boolean).length;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t("identity.create.title")}
        description={t("identity.create.desc")}
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t("dialog.cancel")}
            </Button>
            {name ? (
              <ActionButton op="identity.account.create" variant="primary" question={t("identity.create.question", { name })} onRun={() => void submit()}>
                {t("identity.create.submit")}
              </ActionButton>
            ) : (
              <Button variant="primary" unavailableReason={t("identity.create.incomplete")}>
                {t("identity.create.submit")}
              </Button>
            )}
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <TextField label={t("identity.create.name")} mono value={name} onChange={(e) => setName(e.target.value.trim())} />
          <fieldset className="flex flex-col gap-3">
            <legend className="type-label mb-2 text-fg">{t("identity.col.roles")}</legend>
            <ResourceView resource={roles}>
              {(all) =>
                all.map((r) => (
                  <Switch
                    key={r.name}
                    label={<span className="font-mono">{r.name}</span>}
                    description={r.note || undefined}
                    checked={picked.includes(r.name)}
                    onCheckedChange={(on) => setPicked((p) => (on ? [...p, r.name] : p.filter((x) => x !== r.name)))}
                  />
                ))
              }
            </ResourceView>
            <p className="text-xs text-fg-tertiary">{t("identity.create.rolesHint")}</p>
          </fieldset>
          <Disclosure
            summary={t("identity.create.optional")}
            hint={optionalCount ? t("common.filter.active", { n: optionalCount }) : t("identity.create.optionalHint")}
            defaultOpen={optionalCount > 0}
          >
            <div className="flex flex-col gap-3">
              <TextField label={t("identity.create.host")} mono value={host} onChange={(e) => setHost(e.target.value.trim())} description={t("identity.create.hostHint")} />
              <TextField label={t("identity.create.note")} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </Disclosure>
        </div>
      </DialogContent>
    </Dialog>
  );
}
