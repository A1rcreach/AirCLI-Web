import { clsx } from "clsx";
import { AlertCircle, Info, Lock, ShieldAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import type { ConfigDiffHunk, ConfigDiffPlan, ConfigValidationIssue } from "../../contract/contract";
import { Badge, type BadgeTone } from "../../components/base/Badge";
import { FingerprintText } from "../composite/FingerprintText";

function riskTone(level: string): BadgeTone {
  switch (level) {
    case "critical":
      return "danger";
    case "high":
      return "warning";
    case "medium":
      return "accent";
    case "low":
      return "success";
    default:
      return "neutral";
  }
}

function riskLabelKey(level: string):
  | "configVersion.risk.low"
  | "configVersion.risk.medium"
  | "configVersion.risk.high"
  | "configVersion.risk.critical" {
  switch (level) {
    case "critical":
      return "configVersion.risk.critical";
    case "high":
      return "configVersion.risk.high";
    case "medium":
      return "configVersion.risk.medium";
    default:
      return "configVersion.risk.low";
  }
}

function issueTone(severity: string): BadgeTone {
  switch (severity) {
    case "error":
      return "danger";
    case "warning":
      return "warning";
    default:
      return "neutral";
  }
}

function issueLabelKey(severity: string):
  | "configVersion.diff.issue.error"
  | "configVersion.diff.issue.warning"
  | "configVersion.diff.issue.info" {
  switch (severity) {
    case "error":
      return "configVersion.diff.issue.error";
    case "warning":
      return "configVersion.diff.issue.warning";
    default:
      return "configVersion.diff.issue.info";
  }
}

interface NumberedLine {
  kind: "add" | "del" | "context";
  oldLine: number | null;
  newLine: number | null;
  text: string;
}

function numberHunkLines(hunk: ConfigDiffHunk): NumberedLine[] {
  let oldCursor = hunk.old_start;
  let newCursor = hunk.new_start;
  return (hunk.lines ?? []).map((line) => {
    const kind =
      line.kind === "add" || line.kind === "+"
        ? "add"
        : line.kind === "del" || line.kind === "remove" || line.kind === "-"
          ? "del"
          : "context";
    if (kind === "add") {
      const row: NumberedLine = { kind, oldLine: null, newLine: newCursor, text: line.text };
      newCursor += 1;
      return row;
    }
    if (kind === "del") {
      const row: NumberedLine = { kind, oldLine: oldCursor, newLine: null, text: line.text };
      oldCursor += 1;
      return row;
    }
    const row: NumberedLine = { kind, oldLine: oldCursor, newLine: newCursor, text: line.text };
    oldCursor += 1;
    newCursor += 1;
    return row;
  });
}

export interface ConfigDiffViewProps {
  plan: ConfigDiffPlan;
  className?: string;
}

/**
 * 统一配置差量预演视图：展示风险等级、增删统计、基准/目标 SHA-256、脱敏/截断/校验提示以及结构化 hunks。
 * 零硬编码色值，严格遵循语义令牌，跨暗/浅/液态玻璃/曜光主题一致。
 */
export function ConfigDiffView({ plan, className }: ConfigDiffViewProps) {
  const { t } = useI18n();
  const isZeroBaseline = plan.expected_revision === 0 && !plan.expected_sha256;
  const issues: readonly ConfigValidationIssue[] = plan.issues ?? [];
  const hunks: readonly ConfigDiffHunk[] = plan.hunks ?? [];
  const redactedLines = plan.redacted_lines ?? 0;

  return (
    <div className={clsx("flex flex-col gap-3", className)}>
      <section
        aria-label={t("configVersion.diff.summary")}
        className="flex flex-col gap-2.5 rounded-lg border border-line-subtle/80 bg-inset/60 p-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={riskTone(plan.risk_level)} dot>
              {t(riskLabelKey(plan.risk_level))}
            </Badge>
            <Badge tone="neutral">
              {isZeroBaseline
                ? t("configVersion.diff.zeroBaseline")
                : t("configVersion.diff.baseRevision", { revision: String(plan.expected_revision) })}
            </Badge>
            {plan.stateless ? (
              <span className="inline-flex items-center gap-1 text-xs text-fg-tertiary">
                <ShieldCheck aria-hidden className="size-3.5 text-state-success" />
                {t("configVersion.diff.stateless")}
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
            <span className="font-medium text-state-success">+{plan.added}</span>
            <span className="font-medium text-state-danger">−{plan.removed}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 border-t border-line-subtle/60 pt-2 narrow:grid-cols-2">
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <span className="shrink-0 text-fg-tertiary">{t("configVersion.diff.expectedDigest")}</span>
            {plan.expected_sha256 ? (
              <FingerprintText value={plan.expected_sha256} compact />
            ) : (
              <span className="font-mono text-fg-tertiary">—</span>
            )}
          </div>
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <span className="shrink-0 text-fg-tertiary">{t("configVersion.diff.proposedDigest")}</span>
            <FingerprintText value={plan.proposed_sha256} compact />
          </div>
        </div>
      </section>

      {redactedLines > 0 ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-line-subtle bg-accent-soft/50 px-3 py-2 text-xs text-fg-secondary"
        >
          <Lock aria-hidden className="mt-0.5 size-3.5 shrink-0 text-accent-fg" />
          <span>{t("configVersion.diff.redacted", { count: String(redactedLines) })}</span>
        </div>
      ) : null}

      {plan.truncated ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-state-warning/40 bg-state-warning-soft px-3 py-2 text-xs text-state-warning"
        >
          <TriangleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span>{t("configVersion.diff.truncated")}</span>
        </div>
      ) : null}

      {issues.length > 0 ? (
        <section
          aria-label={t("configVersion.diff.issues", { count: String(issues.length) })}
          className="flex flex-col gap-1.5 rounded-lg border border-line-subtle bg-inset/60 p-3"
        >
          <div className="flex items-center gap-1.5 text-xs font-medium text-fg-secondary">
            <ShieldAlert aria-hidden className="size-3.5 text-state-warning" />
            <span>{t("configVersion.diff.issues", { count: String(issues.length) })}</span>
          </div>
          <ul className="flex flex-col gap-1.5">
            {issues.map((issue, idx) => (
              <li key={issue.code + "-" + idx} className="flex items-start gap-2 text-xs">
                <span className="mt-0.5 shrink-0">
                  <Badge tone={issueTone(issue.severity)}>
                    {t(issueLabelKey(issue.severity))}
                  </Badge>
                </span>
                <div className="min-w-0 flex-1">
                  <span className="mr-1.5 font-mono text-2xs text-fg-tertiary">{issue.code}</span>
                  <span className="text-fg-secondary">{issue.message}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {!plan.changed ? (
        <div className="flex items-center gap-2 rounded-lg border border-line-subtle bg-inset/50 px-4 py-6 text-sm text-fg-tertiary">
          <Info aria-hidden className="size-4 shrink-0" />
          <span>{t("configVersion.diff.noChange")}</span>
        </div>
      ) : hunks.length > 0 ? (
        <div
          role="region"
          aria-label={t("configVersion.diff.viewLabel")}
          className="overflow-hidden rounded-lg border border-line-subtle bg-inset"
        >
          <div className="max-h-[28rem] overflow-auto overscroll-contain font-mono text-xs leading-5">
            {hunks.map((hunk, hIdx) => {
              const rows = numberHunkLines(hunk);
              return (
                <div key={hIdx} className={clsx(hIdx > 0 && "border-t border-line-subtle")}>
                  <div className="sticky top-0 z-10 border-b border-line-subtle/70 bg-raised/90 px-3 py-1 text-2xs text-fg-tertiary backdrop-blur-sm">
                    {t("configVersion.diff.hunk", {
                      oldStart: String(hunk.old_start),
                      oldCount: String(hunk.old_count),
                      newStart: String(hunk.new_start),
                      newCount: String(hunk.new_count),
                    })}
                  </div>
                  {rows.map((row, rIdx) => (
                    <div
                      key={rIdx}
                      className={clsx(
                        "flex gap-2 px-3",
                        row.kind === "add"
                          ? "bg-state-success-soft text-state-success"
                          : row.kind === "del"
                            ? "bg-state-danger-soft text-state-danger"
                            : "text-fg-secondary",
                      )}
                    >
                      <span aria-hidden className="w-8 shrink-0 select-none text-right tabular-nums text-fg-disabled">
                        {row.oldLine ?? ""}
                      </span>
                      <span aria-hidden className="w-8 shrink-0 select-none text-right tabular-nums text-fg-disabled">
                        {row.newLine ?? ""}
                      </span>
                      <span aria-hidden className="w-3 shrink-0 select-none font-semibold">
                        {row.kind === "add" ? "+" : row.kind === "del" ? "−" : " "}
                      </span>
                      <span className="sr-only">
                        {row.kind === "add"
                          ? t("configVersion.diff.added")
                          : row.kind === "del"
                            ? t("configVersion.diff.removed")
                            : ""}
                      </span>
                      <span className="whitespace-pre">{row.text || " "}</span>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      ) : plan.unified_diff ? (
        <pre
          aria-label={t("configVersion.diff.viewLabel")}
          className="max-h-[28rem] overflow-auto overscroll-contain rounded-lg border border-line-subtle bg-inset p-3 font-mono text-xs leading-5 text-fg-secondary"
        >
          {plan.unified_diff}
        </pre>
      ) : (
        <div className="flex items-center gap-2 rounded-lg border border-line-subtle bg-inset/50 px-4 py-6 text-sm text-fg-tertiary">
          <AlertCircle aria-hidden className="size-4 shrink-0" />
          <span>{t("configVersion.diff.emptyHunks")}</span>
        </div>
      )}
    </div>
  );
}
