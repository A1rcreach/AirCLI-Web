import { AlertTriangle, RotateCcw } from "lucide-react";
import { AppLink } from "../routing";
import { useI18n } from "../i18n/i18n-context";
import { PageScaffold } from "../layout/PageScaffold";
import { Button } from "../components/base/Button";
import { CtlError } from "../ctl";

/** 路由渲染或加载出错时的页面（由 src/routing 的错误边界装配）：说明、技术细节、重试与回到总览。 */
export function ErrorPage({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useI18n();
  const ctl = error instanceof CtlError ? error : null;
  const message = error instanceof Error ? error.message : String(error);
  const details = [
    error instanceof Error ? error.name : typeof error,
    message,
    ctl?.status ? "HTTP " + ctl.status : null,
    ctl?.code ? "code " + ctl.code : null,
    ctl?.requestId ? "request " + ctl.requestId : null,
  ].filter(Boolean);
  return (
    <PageScaffold title={t("page.error.title")} regionLabel={t("page.error.title")}>
      <div role="alert" className="max-w-2xl rounded-lg border border-state-danger/40 bg-surface p-5">
        <div className="flex items-start gap-3">
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-state-danger" />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-fg">{ctl?.offline ? t("page.error.offline") : t("page.error.body")}</p>
            <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-md bg-sunken p-3 font-mono text-xs text-fg-secondary">{details.join("\n")}</pre>
            <div className="mt-4 flex items-center gap-3">
              <Button variant="primary" icon={<RotateCcw aria-hidden className="size-3.5" />} onClick={onRetry}>
                {t("page.error.retry")}
              </Button>
              <AppLink to="/overview" className="text-sm text-accent-fg underline-offset-4 hover:underline">
                {t("page.notFound.back")}
              </AppLink>
            </div>
          </div>
        </div>
      </div>
    </PageScaffold>
  );
}
