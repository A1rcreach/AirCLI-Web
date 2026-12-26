import { clsx } from "clsx";
import { Info, Lightbulb } from "lucide-react";
import type { OpticalDiagnostic } from "../../primitive/material";

/**
 * 非阻塞光学诊断提示面板：
 * 仅提供实时对比度、暗色外发光、静态描边与模糊开销的参考提示，
 * 绝不阻断任何实验性主题的保存、导出或构建。
 */
export function OpticalDiagnosticsPanel({
  diagnostics,
  isZh,
}: {
  readonly diagnostics: readonly OpticalDiagnostic[];
  readonly isZh: boolean;
}) {
  if (diagnostics.length === 0) return null;

  return (
    <div
      data-optical-diagnostics=""
      className="studio-card space-y-1.5 rounded-xl border p-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="studio-text-secondary text-[10.5px] font-semibold">
          {isZh ? "光学诊断参考（非阻塞）" : "Optical Diagnostics (Advisory)"}
        </span>
        <span className="studio-text-muted font-mono text-[9.5px]">
          {diagnostics.length}
        </span>
      </div>
      <ul className="space-y-1">
        {diagnostics.map((d) => {
          const isHint = d.severity === "hint";
          return (
            <li
              key={`${d.code}-${d.channel ?? "global"}`}
              className="studio-card-inset flex items-start gap-1.5 rounded-lg border px-2 py-1.5 text-[10px]"
            >
              {isHint ? (
                <Lightbulb className="studio-text-warn mt-0.5 size-3 shrink-0" />
              ) : (
                <Info className="studio-text-accent mt-0.5 size-3 shrink-0" />
              )}
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1">
                  <span
                    className={clsx(
                      "rounded px-1 font-mono text-[9px] font-semibold uppercase",
                      isHint ? "studio-pill-warn" : "studio-pill-accent",
                    )}
                  >
                    {d.severity}
                  </span>
                  {d.metric ? (
                    <span className="studio-text-muted font-mono text-[9.5px] tabular-nums">
                      {d.metric}
                    </span>
                  ) : null}
                  {d.channel ? (
                    <span className="studio-text-muted font-mono text-[9px]">
                      {d.channel}
                    </span>
                  ) : null}
                </div>
                <p className="studio-text-secondary leading-snug">
                  {isZh ? d.message.zh : d.message.en}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
