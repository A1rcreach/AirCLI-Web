import type { ReactNode } from "react";
import { useI18n } from "../../i18n/i18n-context";
import { useDecision } from "../../access/access-context";
import { describeDenial } from "../../access/denial-message";
import type { Action } from "../../access/model";
import { Button } from "../base/Button";
import { ConfirmButton } from "../base/ConfirmButton";
import { HoldToConfirmButton } from "../base/HoldToConfirmButton";
import type { ButtonVariant } from "../base/button-styles";
import { useSettingValue } from "../../settings";

interface ActionButtonProps {
  action: Action;
  /** none：只读或无副作用；confirm：普通写，点击 + 确认气泡；hold：高危，按住确认 */
  confirm: "none" | "confirm" | "hold";
  question?: ReactNode;
  onRun: () => void;
  icon?: ReactNode;
  variant?: ButtonVariant;
  children: ReactNode;
}

/**
 * 业务操作按钮：把“权限判定 → 不可用原因 → 确认档位”串成一个组件，业务页只声明操作。
 * 没权限时按钮仍显示，原因写在提示和 aria-describedby 里。
 */
export function ActionButton({ action, confirm, question, onRun, icon, variant = "secondary", children }: ActionButtonProps) {
  const { t } = useI18n();
  const decision = useDecision(action);
  const holdMs = useSettingValue("ui.confirm_hold_ms", 1200);
  const reason = decision.allowed ? undefined : describeDenial(decision.reason, t);
  if (confirm === "hold") {
    return (
      <HoldToConfirmButton onConfirm={onRun} icon={icon} unavailableReason={reason} holdMs={holdMs}>
        {children}
      </HoldToConfirmButton>
    );
  }
  if (confirm === "confirm") {
    return (
      <ConfirmButton question={question ?? children} onConfirm={onRun} icon={icon} variant={variant} unavailableReason={reason}>
        {children}
      </ConfirmButton>
    );
  }
  return (
    <Button variant={variant} icon={icon} onClick={onRun} unavailableReason={reason}>
      {children}
    </Button>
  );
}
