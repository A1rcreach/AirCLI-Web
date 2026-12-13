import { useEffect, useState } from "react";
import { useI18n } from "../i18n/i18n-context";
import { PageScaffold } from "../layout/PageScaffold";
import { useAccessStore } from "./access-context";
import type { Cause, OpName } from "./model";
import { describeCause } from "./reason";

/** 直接打开无权页面时显示：标题、本地原因，以及服务端 policy.explain 给出的完整理由。 */
export function NoAccessPage({ title, op, cause }: { title: string; op: OpName; cause: Cause }) {
  const { t } = useI18n();
  const store = useAccessStore();
  const [reason, setReason] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    store.explain({ op }).then((e) => alive && setReason(e.reason), () => undefined);
    return () => void (alive = false);
  }, [store, op]);
  return (
    <PageScaffold title={title} regionLabel={title}>
      <div role="status" className="max-w-xl rounded-lg border border-line-subtle bg-surface p-5">
        <p className="text-base font-medium text-fg">{t("access.noAccess.title")}</p>
        <p className="mt-2 text-sm text-fg-secondary">{describeCause(cause, t)}</p>
        {reason ? <p className="mt-3 border-t border-line-subtle pt-3 font-mono text-xs text-fg-tertiary">{t("access.noAccess.server")}: {reason}</p> : null}
        <p className="mt-3 font-mono text-[11px] text-fg-disabled">{op}</p>
      </div>
    </PageScaffold>
  );
}
