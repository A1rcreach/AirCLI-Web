import type { ReactNode } from "react";
import { useI18n } from "../../i18n/i18n-context";
import { describeCause, useAvailability, type OpName } from "../../access";
import { Button } from "../../components/base/Button";
import { ConfirmButton } from "../../components/base/ConfirmButton";
import { HoldToConfirmButton } from "../../components/base/HoldToConfirmButton";
import { TypeToConfirmButton } from "../../components/base/TypeToConfirmButton";
import type { ButtonSize, ButtonVariant } from "../../components/base/button-styles";
import { useSettingValue } from "../../settings";

interface ActionButtonProps {
  /** 要执行的 op；确认档位来自后端操作表 Spec.Confirm（经权限快照下发），业务页不再自定 */
  op: OpName;
  resource?: string;
  /** 被问操作的完整参数（service.create / service.update） */
  params?: unknown;
  /** 操作对象给人看的名字：输入确认（ui.confirm_method = type）时要逐字输入它；缺省用 resource，没有对象的操作（应用网关、全部标为已读……）输入按钮文字 */
  subject?: string;
  question?: ReactNode;
  onRun: () => void;
  icon?: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  /** 业务状态不允许时后端给的原因（例如能力描述符说“正在运行，不能启动”）：权限允许也不可点，原因写这条 */
  blocked?: string;
  children: ReactNode;
}

/**
 * 业务操作按钮：可用性 → 不可用原因 → 确认档位，业务页只声明 op。
 * 高危档按用户的 ui.confirm_method 选按住或输入对象名（subject，缺省 resource，再缺省按钮文字）。
 * 业务状态由业务模块用自己的后端事实给出（blocked），不另做约束层；它优先于权限原因：先说“现在做不了”，再说“你不能做”。
 * 不可用时按钮仍显示，原因写在提示和 aria-describedby 里；权限待定时按钮不可点但不报原因。
 */
export function ActionButton({ op, resource, params, subject, question, onRun, icon, variant = "secondary", size = "md", className, blocked, children }: ActionButtonProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const a = useAvailability(op, resource, params);
  const holdMs = useSettingValue("ui.confirm_hold_ms", 1200);
  const method = useSettingValue<string>("ui.confirm_method", "hold");
  const reason = blocked ? blocked : a.state === "unavailable" ? describeCause(a.cause, i18n) : a.state === "pending" ? t("access.pending") : undefined;
  const tier = a.state === "available" ? a.confirm : "none";
  if (tier === "critical" && method === "type") {
    return (
      <TypeToConfirmButton phrase={subject ?? resource ?? (typeof children === "string" ? children : t("confirm.typeWord"))} onConfirm={onRun} size={size} icon={icon} unavailableReason={reason} className={className}>
        {children}
      </TypeToConfirmButton>
    );
  }
  if (tier === "critical") {
    return (
      <HoldToConfirmButton onConfirm={onRun} size={size} icon={icon} unavailableReason={reason} holdMs={holdMs} className={className}>
        {children}
      </HoldToConfirmButton>
    );
  }
  if (tier === "standard") {
    return (
      <ConfirmButton question={question ?? children} onConfirm={onRun} size={size} icon={icon} variant={variant} unavailableReason={reason} className={className}>
        {children}
      </ConfirmButton>
    );
  }
  return (
    <Button variant={variant} size={size} icon={icon} onClick={onRun} unavailableReason={reason} className={className}>
      {children}
    </Button>
  );
}
