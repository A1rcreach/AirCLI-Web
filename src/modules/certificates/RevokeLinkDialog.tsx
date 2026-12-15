import { useState } from "react";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { TextField } from "../../components/base/TextField";
import { Button } from "../../components/base/Button";
import { Fields } from "../../components/composite/Fields";
import { ActionButton } from "../../components/composite/ActionButton";
import { useRunAction } from "../../components/composite/run-action";
import { useI18n } from "../../i18n/i18n-context";
import { formatDateTime } from "../../i18n/format";
import { useCertSource } from "./cert-source-context";
import { REASON_ISSUE_KEY, revokeReasonIssue } from "./model";
import type { LinkCert } from "./source";

/** 吊销 CTL 链路的当前证书：理由必填；守护进程在同一步换发下一张，确认档（按住 / 点击）来自后端声明。父组件挂载它就是打开。 */
export function RevokeLinkDialog({ cert, onClose, onDone }: { cert: LinkCert; onClose: () => void; onDone: () => void }) {
  const { t, locale } = useI18n();
  const source = useCertSource();
  const run = useRunAction();
  const [reason, setReason] = useState("");
  const issue = revokeReasonIssue(reason);
  const submit = async () => {
    if (await run(() => source.revokeLink(cert.serial, reason.trim()), t("cert.link.revokedDone", { n: cert.generation }))) onDone();
  };
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent
        title={t("cert.link.revokeTitle", { n: cert.generation })}
        description={t("cert.link.revokeDesc")}
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>
              {t("dialog.cancel")}
            </Button>
            {issue ? (
              <Button variant="danger" unavailableReason={t(REASON_ISSUE_KEY[issue])}>
                {t("cert.link.revokeSubmit")}
              </Button>
            ) : (
              <ActionButton op="cert.link.revoke" variant="danger" question={t("cert.link.revokeTitle", { n: cert.generation })} onRun={() => void submit()}>
                {t("cert.link.revokeSubmit")}
              </ActionButton>
            )}
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Fields
            items={[
              [t("cert.link.col.serial"), cert.serial, { mono: true }],
              [t("cert.fingerprint"), cert.fingerprint.replace(/(..)(?=.)/g, "$1:"), { mono: true }],
              [t("cert.col.notAfter"), formatDateTime(locale, cert.notAfter), { mono: true }],
            ]}
          />
          <TextField label={t("cert.revoke.reason")} value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} description={t("cert.revoke.reasonHint")} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
