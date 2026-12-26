import { Compass } from "lucide-react";
import { AppLink } from "../navigation";
import { useI18n } from "../i18n/i18n-context";
import { PageScaffold } from "../layout/PageScaffold";
import { EmptyState } from "../components/composite/EmptyState";
import { buttonClassName } from "../components/base/button-styles";

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <PageScaffold title={t("page.notFound")} regionLabel={t("page.notFound")}>
      <EmptyState
        icon={<Compass className="size-5" />}
        title={t("page.notFound")}
        description={t("page.notFound.hint")}
        actions={
          <AppLink to="/overview" className={buttonClassName("primary", "md")}>
            {t("page.notFound.back")}
          </AppLink>
        }
      />
    </PageScaffold>
  );
}
