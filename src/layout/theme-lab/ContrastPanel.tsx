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

function gradeColors(grade: ContrastGrade, passes: boolean): { readonly bg: string; readonly fg: string } {
  if (!passes || grade === "fail") {
    return { bg: "var(--studio-danger-bg)", fg: "var(--studio-danger)" };
  }
  if (grade === "AA-large") {
    return { bg: "var(--studio-warn-bg)", fg: "var(--studio-warn)" };
  }
  return { bg: "var(--studio-ok-bg)", fg: "var(--studio-ok)" };
}

export function ContrastPanel({ evaluations, isZh, onApplySuggestion }: ContrastPanelProps) {
  const passCount = evaluations.filter((e) => e.passes).length;
  const failCount = evaluations.length - passCount;

  return (
    <div className="space-y-2.5">
      <div
        className="flex items-center justify-between rounded-lg border px-2.5 py-2"
        style={{
          borderColor: failCount > 0 ? "var(--studio-danger)" : "var(--studio-border)",
          background: failCount > 0 ? "var(--studio-danger-bg)" : "var(--studio-bg-elevated)",
        }}
      >
        <div className="flex items-center gap-1.5 text-[11px] font-medium">
          {failCount > 0 ? (
            <AlertTriangle className="size-3.5 shrink-0" style={{ color: "var(--studio-danger)" }} />
          ) : (
            <CheckCircle2 className="size-3.5 shrink-0" style={{ color: "var(--studio-ok)" }} />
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
        <span className="font-mono text-[10px] tabular-nums" style={{ color: "var(--studio-fg-secondary)" }}>
          {passCount}/{evaluations.length}
        </span>
      </div>

      <div className="space-y-1.5">
        {evaluations.map((item) => {
          const badge = gradeColors(item.grade, item.passes);
          return (
            <div
              key={item.spec.id}
              className="rounded-lg border p-2"
              style={{
                borderColor: item.passes ? "var(--studio-border-subtle)" : "var(--studio-danger)",
                background: "var(--studio-bg-elevated)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="inline-flex h-6 w-9 shrink-0 items-center justify-center rounded border font-semibold text-[11px]"
                    style={{
                      backgroundColor: formatRgb(item.effectiveBg),
                      color: formatRgb(item.fg),
                      borderColor: "var(--studio-border)",
                    }}
                  >
                    Aa
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-medium" style={{ color: "var(--studio-fg)" }}>
                      {pickText(item.spec.label, isZh)}
                    </div>
                    <div className="truncate font-mono text-[9.5px]" style={{ color: "var(--studio-fg-muted)" }}>
                      {item.spec.fgToken} / {item.spec.bgToken}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="font-mono text-[11px] font-semibold tabular-nums" style={{ color: "var(--studio-fg)" }}>
                    {item.ratio.toFixed(2)}:1
                  </span>
                  <span
                    className="rounded px-1.5 py-0.5 font-mono text-[9.5px] font-semibold"
                    style={{ background: badge.bg, color: badge.fg }}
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
                    className="mt-1.5 flex items-center justify-between gap-2 border-t pt-1.5 text-[10px]"
                    style={{ borderColor: "var(--studio-border-subtle)" }}
                  >
                    <span style={{ color: "var(--studio-warn)" }}>
                      {isZh
                        ? `目标 ≥ ${item.spec.minRatio}:1 · 建议${suggestion.direction === "lighten" ? "调亮" : "调暗"}前景明度`
                        : `Target ≥ ${item.spec.minRatio}:1 · Suggest ${suggestion.direction === "lighten" ? "lightening" : "darkening"} foreground`}
                    </span>
                    <button
                      type="button"
                      onClick={() => onApplySuggestion(item.spec.fgToken, formatHex(suggestion.suggested, true))}
                      className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-medium transition-colors"
                      style={{ background: "var(--studio-bg-active)", color: "var(--studio-accent)" }}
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
