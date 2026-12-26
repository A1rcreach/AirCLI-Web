import type { CSSProperties } from "react";
import { clsx } from "clsx";
import { AlertTriangle, CheckCircle2, Sparkles } from "lucide-react";
import { formatHex, formatRgb, type ContrastEvaluation, type ContrastGrade } from "./color-engine";
import { pickText } from "./token-schema";

interface ContrastPanelProps {
  readonly evaluations: readonly ContrastEvaluation[];
  readonly isZh: boolean;
  readonly onApplySuggestion: (tokenName: string, value: string) => void;
}

function gradeLabel(grade: ContrastGrade, isZh: boolean): string {
  switch (grade) {
    case "AAA":
      return "AAA";
    case "AA":
      return "AA";
    case "AA-large":
      return isZh ? "AA 大字" : "AA Large";
    case "fail":
      return isZh ? "不达标" : "Fail";
  }
}

function gradeBadgeClass(grade: ContrastEvaluation["grade"], passes: boolean): string {
  if (!passes) return "studio-btn-danger";
  if (grade === "AAA" || grade === "AA") return "studio-pill-ok";
  return "studio-pill-warn";
}

export function ContrastPanel({ evaluations, isZh, onApplySuggestion }: ContrastPanelProps) {
  const passCount = evaluations.filter((e) => e.passes).length;
  const failCount = evaluations.length - passCount;

  return (
    <div className="space-y-2.5">
      <div
        className={clsx(
          "flex items-center justify-between rounded-lg border px-2.5 py-2",
          failCount > 0 ? "studio-banner-danger" : "studio-card",
        )}
      >
        <div className="flex items-center gap-1.5 text-[11px] font-medium">
          {failCount > 0 ? (
            <AlertTriangle className="studio-text-danger size-3.5 shrink-0" />
          ) : (
            <CheckCircle2 className="studio-text-ok size-3.5 shrink-0" />
          )}
          <span>
            {failCount > 0
              ? isZh
                ? `${failCount} 组对比度未达 WCAG 标准（已放行实验，建议微调）`
                : `${failCount} pair(s) below WCAG target (non-blocking)`
              : isZh
                ? `全部 ${passCount} 组核心语义色对满足 WCAG 对比度`
                : `All ${passCount} semantic pairs pass WCAG`}
          </span>
        </div>
        <span className="studio-text-secondary font-mono text-[10px] tabular-nums">
          {passCount}/{evaluations.length}
        </span>
      </div>

      <div className="space-y-1.5">
        {evaluations.map((item) => {
          const badgeClass = gradeBadgeClass(item.grade, item.passes);
          return (
            <div
              key={item.spec.id}
              className={clsx("studio-card rounded-lg border p-2", !item.passes && "border-(--studio-danger)")}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="studio-contrast-preview inline-flex h-6 w-9 shrink-0 items-center justify-center rounded border font-semibold text-[11px]"
                    style={{
                      "--studio-preview-bg": formatRgb(item.effectiveBg),
                      "--studio-preview-fg": formatRgb(item.fg),
                    } as CSSProperties}
                  >
                    Aa
                  </span>
                  <div className="min-w-0">
                    <div className="studio-text truncate text-[11px] font-medium">
                      {pickText(item.spec.label, isZh)}
                    </div>
                    <div className="studio-text-muted truncate font-mono text-[9.5px]">
                      {item.spec.fgToken} / {item.spec.bgToken}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="studio-text font-mono text-[11px] font-semibold tabular-nums">
                    {item.ratio.toFixed(2)}:1
                  </span>
                  <span
                    className={clsx("rounded px-1.5 py-0.5 font-mono text-[9.5px] font-semibold", badgeClass)}
                  >
                    {gradeLabel(item.grade, isZh)}
                  </span>
                </div>
              </div>

              {(() => {
                const suggestion = !item.passes ? item.suggestion : null;
                if (!suggestion) return null;
                return (
                  <div
                    className="studio-divider mt-1.5 flex items-center justify-between gap-2 border-t pt-1.5 text-[10px]"
                  >
                    <span className="studio-text-warn">
                      {isZh
                        ? `目标 ≥ ${item.spec.minRatio}:1 · 建议${suggestion.direction === "lighten" ? "调亮" : "调暗"}前景明度`
                        : `Target ≥ ${item.spec.minRatio}:1 · Suggest ${suggestion.direction === "lighten" ? "lightening" : "darkening"} foreground`}
                    </span>
                    <button
                      type="button"
                      onClick={() => onApplySuggestion(item.spec.fgToken, formatHex(suggestion.suggested, true))}
                      className="studio-pill-accent inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-medium transition-colors"
                    >
                      <Sparkles className="size-3" />
                      {isZh ? `微调至 ${suggestion.achievedRatio.toFixed(1)}:1` : `Nudge ${suggestion.achievedRatio.toFixed(1)}:1`}
                    </button>
                  </div>
                );
              })()}
            </div>
          );
        })}
      </div>
    </div>
  );
}
