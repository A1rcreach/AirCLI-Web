import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { HashText } from "../../components/composite/HashText";
import { useI18n } from "../../i18n/i18n-context";
import { unixSeconds } from "../../primitive/time";
import type { BackupPolicy, BackupPolicyPreview } from "./model";

/** 服务端计划与保留预演对话框 */
export function PolicyPreviewDialog({
  preview,
  onClose,
}: {
  preview: { policy: BackupPolicy; result: BackupPolicyPreview } | null;
  onClose: () => void;
}) {
  const { t, format } = useI18n();
  return (
    <Dialog open={Boolean(preview)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={t("backups.policies.previewDialogTitle")}
        description={preview?.policy.name}
        footer={<Button type="button" onClick={onClose}>{t("common.close")}</Button>}
      >
        {preview ? (
          <div className="flex flex-col gap-3 text-xs">
            <div>
              <p className="font-medium text-fg">{t("backups.policies.previewNextTitle")}</p>
              <ul className="mt-1.5 flex flex-col gap-1 font-mono text-2xs tabular-nums text-fg-secondary">
                {preview.result.next_runs.map((ts) => (
                  <li key={ts}>{format.dateTime(unixSeconds(ts))}</li>
                ))}
              </ul>
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t border-line-subtle pt-3">
              <Badge tone="neutral">{t("backups.policies.previewKeep", { count: String(preview.result.keep_ids.length) })}</Badge>
              <Badge tone="neutral">{t("backups.policies.previewDelete", { count: String(preview.result.delete_ids.length) })}</Badge>
            </div>
            {preview.result.anchor_id ? (
              <div className="flex items-center gap-2 text-fg-secondary">
                <span>{t("backups.policies.previewAnchor")}:</span>
                <HashText value={preview.result.anchor_id} size={12} />
              </div>
            ) : null}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
