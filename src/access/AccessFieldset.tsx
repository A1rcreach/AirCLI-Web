import { useId, useState, type ReactNode } from "react";
import { useI18n } from "../i18n/i18n-context";
import { useAvailability } from "./access-context";
import { ExplainCard } from "./ExplainCard";
import { FieldsetReasonContext } from "./fieldset-context";
import type { OpName } from "./model";
import { describeCause } from "./reason";

/**
 * 一组表单控件共用一个写 op 时的门禁：不可用时组仍显示，顶部写明原因（可展开服务端说明），
 * 组内控件经 useFieldsetReason 拿到同一原因，各自呈现为 aria-disabled（仍可聚焦），不用原生 disabled。
 */
export function AccessFieldset({ op, resource, params, legend, children }: { op: OpName; resource?: string; params?: unknown; legend?: ReactNode; children: ReactNode }) {
  const i18n = useI18n();
  const { t } = i18n;
  const a = useAvailability(op, resource, params);
  const reasonId = useId();
  const [why, setWhy] = useState(false);
  const reason = a.state === "unavailable" ? describeCause(a.cause, i18n) : a.state === "pending" ? t("access.pending") : undefined;
  return (
    <fieldset aria-disabled={reason ? true : undefined} aria-describedby={reason ? reasonId : undefined} className="min-w-0">
      {legend ? <legend className="sr-only">{legend}</legend> : null}
      {a.state === "unavailable" ? (
        <div id={reasonId} role="note" className="mb-4 rounded-md border border-line-subtle bg-surface px-3 py-2 text-sm text-fg-secondary">
          <span>{reason}</span>
          {a.cause.kind === "policy" ? (
            <button type="button" aria-expanded={why} onClick={() => setWhy(!why)} className="ml-2 text-xs text-accent-fg hover:underline">
              {t("access.explain.why")}
            </button>
          ) : null}
          {why ? <ExplainCard need={{ op, ...(resource === undefined ? {} : { resource }), ...(params === undefined ? {} : { params }) }} className="mt-2" /> : null}
        </div>
      ) : null}
      <FieldsetReasonContext.Provider value={reason}>{children}</FieldsetReasonContext.Provider>
    </fieldset>
  );
}
