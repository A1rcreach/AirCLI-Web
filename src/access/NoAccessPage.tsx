import { useI18n } from "../i18n/i18n-context";
import { PageScaffold } from "../layout/PageScaffold";
import { ExplainCard } from "./ExplainCard";
import type { Cause, OpName } from "./model";
import { describeCause } from "./reason";

/** 直接打开无权页面时显示：标题、本地原因，以及服务端 access.explain 给出的完整说明。 */
export function NoAccessPage({ title, op, cause }: { title: string; op: OpName; cause: Cause }) {
  const i18n = useI18n();
  const { t } = i18n;
  return (
    <PageScaffold title={title} regionLabel={title}>
      <div role="status" className="max-w-xl rounded-lg border border-line-subtle bg-surface p-5">
        <p className="text-base font-medium text-fg">{t("access.noAccess.title")}</p>
        <p className="mt-2 text-sm text-fg-secondary">{describeCause(cause, i18n)}</p>
        {cause.kind === "policy" ? <ExplainCard need={{ op }} className="mt-4" /> : null}
      </div>
    </PageScaffold>
  );
}
