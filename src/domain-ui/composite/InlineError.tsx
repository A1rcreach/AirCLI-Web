import { AlertCircle } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { ControlError } from "../../control";
import { errorCodeTitleKey } from "./error-code-titles";

/**
 * 行内错误：业务操作被后端拒绝（收养被拒、新建重名……）时贴在表单旁边的一小块，不占整页。
 * 第一行是按错误码（不是按消息文字）选的一句话说明，第二行是后端给的原因，请求 ID 小字写在最后，方便对照审计。
 * 连不上控制服务时只说连不上。加载失败、页面级错误仍用 ErrorCallout。
 */
export function InlineError({ error }: { error: unknown }) {
  const { t, text } = useI18n();
  const controlError = error instanceof ControlError ? error : null;
  const key = errorCodeTitleKey(controlError?.code);
  const message = controlError?.text ? text(controlError.text) : error instanceof Error ? error.message : String(error);
  return (
    <div role="alert" className="flex items-start gap-2 rounded-md border border-state-danger/40 bg-state-danger-soft px-3 py-2 text-sm">
      <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0 text-state-danger" />
      <div className="flex min-w-0 flex-col gap-0.5">
        {controlError?.offline ? (
          <p className="text-fg">{t("error.offline")}</p>
        ) : (
          <>
            {key ? <p className="font-medium text-fg">{t(key)}</p> : null}
            <p className="break-words text-fg-secondary">{message}</p>
          </>
        )}
        {controlError?.code || controlError?.requestId ? (
          <p className="font-mono text-2xs text-fg-tertiary">{[controlError.code, controlError.requestId ? t("error.requestId", { id: controlError.requestId }) : null].filter(Boolean).join(" · ")}</p>
        ) : null}
      </div>
    </div>
  );
}
