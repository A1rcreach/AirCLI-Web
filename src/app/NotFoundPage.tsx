import { AppLink } from "../routing";
import { useI18n } from "../i18n/i18n-context";
import { PageScaffold } from "../layout/PageScaffold";

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <PageScaffold title={t("page.notFound")} regionLabel={t("page.notFound")}>
      <AppLink to="/overview" className="text-accent-fg underline-offset-4 hover:underline">
        {t("page.notFound.back")}
      </AppLink>
    </PageScaffold>
  );
}
