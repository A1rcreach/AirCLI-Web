import { useState } from "react";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { TextField } from "../../components/base/TextField";
import { Button } from "../../components/base/Button";
import { ActionButton } from "../../components/composite/ActionButton";
import { useRunAction } from "../../components/composite/run-action";
import { useI18n } from "../../i18n/i18n-context";
import { parseDomains } from "./model";
import { useCertSource } from "./cert-source-context";

const NAME = /^[a-z0-9][a-z0-9.-]{0,62}$/;

/** 向 ACME 目录申请证书：名字 + 域名；密钥由守护进程生成，网页只拿到公开记录。 */
export function AcmeDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (open: boolean) => void; onDone: (name: string) => void }) {
  const { t } = useI18n();
  const source = useCertSource();
  const run = useRunAction();
  const [name, setName] = useState("");
  const [domains, setDomains] = useState("");
  const list = parseDomains(domains);
  const nameError = name && !NAME.test(name) ? t("cert.acme.nameRule") : undefined;
  const ready = NAME.test(name) && list.length > 0;
  const submit = async () => {
    if (await run(() => source.acme(name, list), t("cert.acme.done", { name }))) {
      onDone(name);
      setName("");
      setDomains("");
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t("cert.acme.title")}
        description={t("cert.acme.desc")}
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t("dialog.cancel")}
            </Button>
            {ready ? (
              <ActionButton op="cert.acme" variant="primary" onRun={() => void submit()}>
                {t("cert.acme.submit")}
              </ActionButton>
            ) : (
              <Button variant="primary" unavailableReason={t("cert.acme.incomplete")}>
                {t("cert.acme.submit")}
              </Button>
            )}
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <TextField label={t("cert.acme.name")} mono value={name} onChange={(e) => setName(e.target.value.trim().toLowerCase())} error={nameError} description={t("cert.acme.nameHint")} />
          <TextField label={t("cert.acme.domains")} mono value={domains} onChange={(e) => setDomains(e.target.value)} description={list.length ? list.join(" · ") : t("cert.acme.domainsHint")} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
