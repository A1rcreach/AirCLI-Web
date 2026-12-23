import { useState } from "react";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { TextField } from "../../components/base/TextField";
import { Button } from "../../components/base/Button";
import { Fields } from "../../components/composite/Fields";
import { ActionButton } from "../../components/composite/ActionButton";
import { useI18n } from "../../i18n/i18n-context";

import { queryKeys, useActionMutation } from "../../api";
import { useSources } from "../../app/sources-context";
import { REASON_ISSUE_KEY, revokeReasonIssue } from "./model";
import type { ChannelCert } from "./source";
import { unixSeconds } from "../../primitive/time";

/** 吊销控制服务内部通道的当前证书：理由必填；主机代理在同一步换发下一张，确认档（按住 / 点击）来自后端声明。父组件挂载它就是打开。 */
export function RevokeChannelCertDialog({ cert, onClose, onDone }: { cert: ChannelCert; onClose: () => void; onDone: () => void }) {
  const { t, format } = useI18n();
  const source = useSources().certs;

  const [reason, setReason] = useState("");
  const revokeChannelCert = useActionMutation({
    mutationFn: () => source.revokeChannelCert(cert.serial, reason.trim()),
    success: () => t("cert.channel.revokedDone", { n: cert.generation }),
    invalidate: [queryKeys.hub.certs.all],
    onSuccess: () => onDone(),
  });  const issue = revokeReasonIssue(reason);
  const submit = async () => {
    await revokeChannelCert.run();
  };
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent
        title={t("cert.channel.revokeTitle", { n: cert.generation })}
        description={t("cert.channel.revokeDesc")}
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>
              {t("dialog.cancel")}
            </Button>
            {issue ? (
              <Button variant="danger" unavailableReason={t(REASON_ISSUE_KEY[issue])}>
                {t("cert.channel.revokeSubmit")}
              </Button>
            ) : (
              <ActionButton op="cert.channel.revoke" subject={cert.channel} variant="danger" question={t("cert.channel.revokeTitle", { n: cert.generation })} onRun={() => void submit()}>
                {t("cert.channel.revokeSubmit")}
              </ActionButton>
            )}
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Fields
            items={[
              [t("cert.channel.col.serial"), cert.serial, { mono: true }],
              [t("cert.fingerprint"), cert.fingerprint.replace(/(..)(?=.)/g, "$1:"), { mono: true }],
              [t("cert.col.notAfter"), format.dateTime(unixSeconds(cert.notAfter)), { mono: true }],
            ]}
          />
          <TextField label={t("cert.revoke.reason")} value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} description={t("cert.revoke.reasonHint")} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
