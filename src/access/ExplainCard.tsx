import { useEffect, useState } from "react";
import { clsx } from "clsx";
import { useI18n } from "../i18n/i18n-context";
import { useAccessStore } from "./access-context";
import type { Explanation, ExplainNeed } from "./model";
import { reasonText } from "./reason";
import { ruleLabel } from "./rule";

/** 服务端对“为什么能 / 不能”的完整说明（access.explain）：裁决、命中规则、理由（契约文案）、参与判定的角色与逐步记录（文案键）。 */
export function ExplainCard({ need, className }: { need: ExplainNeed; className?: string }) {
  const i18n = useI18n();
  const { t } = i18n;
  const store = useAccessStore();
  const [result, setResult] = useState<Explanation | "failed" | null>(null);
  const { op, resource, account } = need;
  useEffect(() => {
    let alive = true;
    store.explain({ op, ...(resource === undefined ? {} : { resource }), ...(account === undefined ? {} : { account }) }).then(
      (e) => alive && setResult(e),
      () => alive && setResult("failed"),
    );
    return () => void (alive = false);
  }, [store, op, resource, account]);
  return (
    <section aria-label={t("access.explain.title")} aria-busy={result === null} className={clsx("rounded-md border border-line-subtle bg-inset p-3 text-sm", className)}>
      <p className="type-overline mb-2">{t("access.explain.title")}</p>
      {result === null ? <p className="text-fg-tertiary">{t("access.pending")}</p> : null}
      {result === "failed" ? <p className="text-fg-tertiary">{t("access.explain.failed")}</p> : null}
      {result && result !== "failed" ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
          <dt className="text-fg-tertiary">{t("access.explain.verdict")}</dt>
          <dd className={result.allow ? "text-state-success" : "text-state-danger"}>{t(result.allow ? "access.explain.allow" : "access.explain.deny")}</dd>
          <dt className="text-fg-tertiary">{t("access.explain.reason")}</dt>
          <dd className="text-fg-secondary">{reasonText(result.reasonCode || "no-rule", i18n)}</dd>
          {result.rule ? (
            <>
              <dt className="text-fg-tertiary">{t("access.explain.rule")}</dt>
              <dd className="text-fg-secondary" title={result.rule}>
                {ruleLabel(result.rule, t)}
              </dd>
            </>
          ) : null}
          <dt className="text-fg-tertiary">{t("access.explain.roles")}</dt>
          <dd className="font-mono text-xs text-fg-secondary">{result.roles.join(" + ") || "—"}</dd>
          {result.fields ? (
            <>
              <dt className="text-fg-tertiary">fields</dt>
              <dd className="font-mono text-xs text-fg-secondary">
                {result.fields.all ? "*" : result.fields.list?.length ? result.fields.list.join(", ") : "∅"}
              </dd>
            </>
          ) : null}
          {result.trace.length ? (
            <>
              <dt className="text-fg-tertiary">{t("access.explain.trace")}</dt>
              <dd>
                <ol className="flex flex-col gap-0.5 text-xs text-fg-secondary">
                  {result.trace.map((line, i) => (
                    <li key={i}>{i18n.text(line)}</li>
                  ))}
                </ol>
              </dd>
            </>
          ) : null}
          {account ? (
            <>
              <dt className="text-fg-tertiary">{t("access.explain.account")}</dt>
              <dd className="font-mono text-xs text-fg-secondary">{account}</dd>
            </>
          ) : null}
          <dt className="text-fg-tertiary">op</dt>
          <dd className="font-mono text-xs text-fg-tertiary">
            {op}
            {resource ? " · " + resource : ""}
          </dd>
        </dl>
      ) : null}
    </section>
  );
}
