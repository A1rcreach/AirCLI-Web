import { AppLink } from "../navigation";
import { useI18n } from "../i18n/i18n-context";
import { PageScaffold } from "../layout/PageScaffold";
import { ErrorCallout } from "../components/composite/ErrorCallout";

/** 路由渲染或加载出错时的页面（由 src/routing 的错误边界装配）：说明、技术细节、重试与回到总览。 */
export function ErrorPage({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <PageScaffold title={t("page.error.title")} description={t("page.error.body")} regionLabel={t("page.error.title")}>
      <div className="mx-auto max-w-xl">
        <ErrorCallout
          error={error}
          onRetry={onRetry}
          extra={
            <AppLink to="/overview" className="text-sm text-accent-fg underline-offset-4 hover:underline">
              {t("page.notFound.back")}
            </AppLink>
          }
        />
      </div>
    </PageScaffold>
  );
}
