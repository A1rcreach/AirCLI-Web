import { ShieldOff } from "lucide-react";
import { useI18n } from "../i18n/i18n-context";
import { PageScaffold } from "../layout/PageScaffold";
import { EmptyState } from "../components/composite/EmptyState";
import { ExplainCard } from "./ExplainCard";
import type { Cause, OpName } from "./model";
import { describeCause } from "./reason";

/** 直接打开无权页面时显示：标题、本地原因，以及服务端 access.explain 给出的完整说明。 */
export function NoAccessPage({ title, op, cause }: { title: string; op: OpName; cause: Cause }) {
  const i18n = useI18n();
  const { t } = i18n;
  return (
    <PageScaffold title={title} regionLabel={title}>
      <EmptyState
        icon={<ShieldOff className="size-5" />}
        title={t("access.noAccess.title")}
        description={describeCause(cause, i18n)}
      />
      {cause.kind === "policy" ? (
        <div className="mx-auto mt-4 max-w-xl">
          <ExplainCard need={{ op }} />
        </div>
      ) : null}
    </PageScaffold>
  );
}
