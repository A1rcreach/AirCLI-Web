import { useId, useState, type ReactNode } from "react";
import { useI18n } from "../../i18n/i18n-context";
import { describeCause, useAvailability, type OpName } from "../../access";
import { useSettingValue } from "../../settings";
import { Button } from "../../components/base/Button";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { HoldToConfirmButton } from "../../components/base/HoldToConfirmButton";

export interface PendingMenuAction {
  op: OpName;
  resource?: string;
  /** 高危输入确认时的逐字目标；缺省依次用 resource、label */
  subject?: string;
  label: string;
  question: ReactNode;
  detail?: ReactNode;
  danger?: boolean;
  onRun: () => void;
}

/**
 * 菜单项触发的二次确认对话框：
 * 与 ActionButton 严格共用同一套后端确认档位（none / standard / critical）与用户偏好（hold / type），
 * 确保收进下拉菜单的高危与普通写操作不绕过任何安全确认。
 */
export function ActionConfirmDialog({ action, onClose }: { action: PendingMenuAction | null; onClose: () => void }) {
  if (!action) return null;
  return <ActionConfirmBody action={action} onClose={onClose} />;
}

function ActionConfirmBody({ action, onClose }: { action: PendingMenuAction; onClose: () => void }) {
  const i18n = useI18n();
  const { t } = i18n;
  const a = useAvailability(action.op, action.resource);
  const holdMs = useSettingValue("ui.confirm_hold_ms", 1200);
  const method = useSettingValue<string>("ui.confirm_method", "hold");
  const [typed, setTyped] = useState("");
  const inputId = useId();
  const reason = a.state === "unavailable" ? describeCause(a.cause, i18n) : a.state === "pending" ? t("access.pending") : undefined;
  const tier = a.state === "available" ? a.confirm : "none";
  const phrase = action.subject ?? action.resource ?? action.label;
  const match = typed.trim() === phrase;

  const confirmAndClose = () => {
    onClose();
    action.onRun();
  };

  if (tier === "critical" && method === "type") {
    return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent
          title={action.label}
          description={action.question}
          width="sm"
          footer={
            <>
              <Button variant="ghost" onClick={onClose}>
                {t("confirm.cancel")}
              </Button>
              <Button
                variant="danger"
                unavailableReason={reason ?? (match ? undefined : t("confirm.typeMismatch"))}
                onClick={confirmAndClose}
              >
                {t("confirm.ok")}
              </Button>
            </>
          }
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!match || reason) return;
              confirmAndClose();
            }}
            className="flex flex-col gap-2"
          >
            {action.detail ? <p className="text-xs text-fg-tertiary">{action.detail}</p> : null}
            <label htmlFor={inputId} className="type-label block text-fg">
              {t("confirm.typePrompt")}{" "}
              <code className="rounded-xs bg-inset px-1 font-mono text-xs text-state-danger">{phrase}</code>
            </label>
            <input
              id={inputId}
              autoFocus
              autoComplete="off"
              spellCheck={false}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              className="h-9 w-full rounded-md border border-line bg-inset px-2.5 font-mono text-sm text-fg outline-none focus-visible:border-accent"
            />
          </form>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={action.label}
        description={action.question}
        width="sm"
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>
              {t("confirm.cancel")}
            </Button>
            {tier === "critical" ? (
              <HoldToConfirmButton holdMs={holdMs} unavailableReason={reason} onConfirm={confirmAndClose}>
                {action.label}
              </HoldToConfirmButton>
            ) : (
              <Button
                variant={action.danger ? "danger" : "primary"}
                unavailableReason={reason}
                onClick={confirmAndClose}
              >
                {t("confirm.ok")}
              </Button>
            )}
          </>
        }
      >
        {action.detail ? <p className="text-xs text-fg-tertiary">{action.detail}</p> : null}
      </DialogContent>
    </Dialog>
  );
}
