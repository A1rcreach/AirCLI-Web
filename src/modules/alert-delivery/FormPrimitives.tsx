import type { NotifyChannelInfo } from "../../contract/contract";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../../components/base/Button";

export interface FormDialogFooterProps {
  readonly onCancel: () => void;
  readonly onSave: () => void;
  readonly saveDisabled?: boolean;
  readonly saveLabel?: string;
  readonly saveVariant?: "primary" | "danger";
}

/** 告警外送弹窗统一底部操作栏：取消 + 确认/保存。 */
export function FormDialogFooter({
  onCancel,
  onSave,
  saveDisabled = false,
  saveLabel,
  saveVariant = "primary",
}: FormDialogFooterProps) {
  const { t } = useI18n();
  return (
    <>
      <Button type="button" variant="ghost" onClick={onCancel}>
        {t("common.cancel")}
      </Button>
      <Button type="button" variant={saveVariant} disabled={saveDisabled} onClick={onSave}>
        {saveLabel ?? t("alertDelivery.save")}
      </Button>
    </>
  );
}

export interface ChannelChipPickerProps {
  readonly label: string;
  readonly channels: readonly NotifyChannelInfo[];
  readonly selectedIds: readonly string[];
  readonly onToggle: (channelId: string) => void;
  readonly emptyHint?: string;
  readonly error?: string;
}

/** 共享渠道多选标签组（路由目标渠道与升级目标渠道复用）。 */
export function ChannelChipPicker({
  label,
  channels,
  selectedIds,
  onToggle,
  emptyHint,
  error,
}: ChannelChipPickerProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="type-label text-fg">{label}</span>
      {channels.length === 0 ? (
        emptyHint ? <p className="text-xs text-fg-tertiary">{emptyHint}</p> : null
      ) : (
        <div className="flex flex-wrap gap-2">
          {channels.map((ch) => (
            <label
              key={ch.id}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-line-subtle bg-page px-2.5 py-1.5 text-xs text-fg transition-colors hover:border-line"
            >
              <input
                type="checkbox"
                checked={selectedIds.includes(ch.id)}
                onChange={() => onToggle(ch.id)}
                className="size-3.5 accent-accent"
              />
              <span>{ch.name}</span>
            </label>
          ))}
        </div>
      )}
      {error ? (
        <p role="alert" className="text-2xs text-state-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
