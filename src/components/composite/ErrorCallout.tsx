import { AlertTriangle, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../base/Button";
import { ControlError } from "../../control";

/** 出错说明：一句话、技术细节（错误名、HTTP 状态、错误码、请求 ID）、重试。错误页与页内加载失败共用。 */
export function ErrorCallout({ error, onRetry, extra }: { error: unknown; onRetry?: () => void; extra?: ReactNode }) {
  const { t } = useI18n();
  const controlError = error instanceof ControlError ? error : null;
  const message = error instanceof Error ? error.message : String(error);
  const details = [
    error instanceof Error ? error.name : typeof error,
    message,
    controlError?.status ? "HTTP " + controlError.status : null,
    controlError?.code ? "code " + controlError.code : null,
    controlError?.requestId ? "request " + controlError.requestId : null,
  ].filter(Boolean);
  return (
    <div role="alert" className="max-w-2xl rounded-lg border border-state-danger/40 bg-surface p-5">
      <div className="flex items-start gap-3">
        <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-state-danger" />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-fg">{controlError?.offline ? t("page.error.offline") : t("page.error.body")}</p>
          <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-md bg-inset p-3 font-mono text-xs text-fg-secondary">{details.join("\n")}</pre>
          {onRetry || extra ? (
            <div className="mt-4 flex items-center gap-3">
              {onRetry ? (
                <Button variant="primary" icon={<RotateCcw aria-hidden className="size-3.5" />} onClick={onRetry}>
                  {t("page.error.retry")}
                </Button>
              ) : null}
              {extra}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
