import { useState, type ReactNode } from "react";
import { AlertTriangle, ChevronDown, Copy, Check, RotateCcw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../../components/base/Button";
import { ControlError } from "../../control";
import { errorCodeTitleKey } from "./error-code-titles";

/**
 * 产品化错误提示卡片：
 * 默认展示人性化的问题说明与恢复建议；技术诊断细节（HTTP 状态、错误码、请求 ID）收纳进可折叠面板。
 */
export function ErrorCallout({ error, onRetry, extra }: { error: unknown; onRetry?: () => void; extra?: ReactNode }) {
  const { t, text } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const controlError = error instanceof ControlError ? error : null;
  const message = controlError?.text ? text(controlError.text) : error instanceof Error ? error.message : String(error);
  // 标题按真实失败原因区分：离线、已知契约错误码、其它控制服务失败（加载失败）、非控制服务异常（渲染期崩溃沿用通用说明）
  const codeTitle = controlError ? errorCodeTitleKey(controlError.code) : null;
  const headline = controlError?.offline
    ? t("page.error.offline")
    : codeTitle
      ? t(codeTitle)
      : controlError
        ? t("page.error.loadFailed")
        : t("page.error.body");

  const details = [
    error instanceof Error ? error.name : typeof error,
    message,
    controlError?.status ? "HTTP " + controlError.status : null,
    controlError?.code ? "code " + controlError.code : null,
    controlError?.requestId ? "request " + controlError.requestId : null,
  ].filter(Boolean);

  const copyDiagnostics = () => {
    void globalThis.navigator?.clipboard?.writeText(details.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div role="alert" className="max-w-2xl rounded-xl border border-state-danger/35 bg-(--card-bg) p-5 shadow-(--card-shadow)">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-state-danger-soft text-state-danger">
          <AlertTriangle aria-hidden className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-fg">
            {headline}
          </p>
          {message && message !== "Failed to fetch" ? (
            <p className="mt-1 text-xs leading-relaxed text-fg-secondary">{message}</p>
          ) : null}
          {controlError?.requestId ? (
            <p className="mt-1 font-mono text-2xs text-fg-tertiary">request {controlError.requestId}</p>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {onRetry ? (
              <Button variant="primary" size="sm" icon={<RotateCcw aria-hidden className="size-3.5" />} onClick={onRetry}>
                {t("page.error.retry")}
              </Button>
            ) : null}
            {extra}
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 rounded-sm px-2 py-1 text-xs text-fg-tertiary transition-colors hover:bg-hover hover:text-fg"
            >
              <span>{t("page.error.diagnostics")}</span>
              <ChevronDown aria-hidden className={`size-3.5 transition-transform duration-fast ${expanded ? "rotate-180" : ""}`} />
            </button>
          </div>

          {expanded ? (
            <div className="mt-3 overflow-hidden rounded-lg border border-line-subtle bg-inset animate-disclosure-in">
              <div className="flex items-center justify-between border-b border-line-subtle px-3 py-1.5 text-2xs text-fg-tertiary">
                <span className="font-mono">{controlError?.code ?? "Diagnostics"}</span>
                <button
                  type="button"
                  onClick={copyDiagnostics}
                  className="inline-flex items-center gap-1 text-fg-secondary hover:text-fg"
                >
                  {copied ? <Check aria-hidden className="size-3 text-state-success" /> : <Copy aria-hidden className="size-3" />}
                  <span>{copied ? t("action.copied") : t("action.copy")}</span>
                </button>
              </div>
              <pre className="overflow-x-auto whitespace-pre-wrap p-3 font-mono text-xs text-fg-secondary">
                {details.join("\n")}
              </pre>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
