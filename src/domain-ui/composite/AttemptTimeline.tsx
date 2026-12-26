import { clsx } from "clsx";
import type { NotifyDeliveryAttemptInfo } from "../../contract/contract";
import { useI18n } from "../../i18n/i18n-context";
import { Badge, type BadgeTone } from "../../components/base/Badge";
import { Time } from "./Time";
import { unixSeconds } from "../../primitive/time";

function outcomeTone(outcome: string): BadgeTone {
  switch (outcome) {
    case "sent":
    case "ok":
    case "success":
      return "success";
    case "rate_limited":
    case "retry":
    case "timeout":
      return "warning";
    case "failed":
    case "dead":
    case "error":
      return "danger";
    default:
      return "neutral";
  }
}

export interface AttemptTimelineProps {
  readonly attempts: readonly NotifyDeliveryAttemptInfo[];
  readonly now: number;
}

/**
 * 投递尝试时间线：按尝试序号清晰展示状态、HTTP/SMTP 状态码、耗时、时间与脱敏错误摘要。
 */
export function AttemptTimeline({ attempts, now }: AttemptTimelineProps) {
  const { t } = useI18n();
  if (attempts.length === 0) {
    return <p className="py-4 text-xs text-fg-tertiary">{t("attemptTimeline.empty")}</p>;
  }
  return (
    <ol className="relative flex flex-col gap-3 pl-4 before:absolute before:top-2 before:bottom-2 before:left-[5px] before:w-px before:bg-line-subtle">
      {attempts.map((a) => {
        const tone = outcomeTone(a.outcome);
        return (
          <li key={a.id} className="relative flex flex-col gap-1">
            <span
              aria-hidden
              className={clsx(
                "absolute top-1.5 -left-4 size-2.5 rounded-full border-2 border-(--card-bg)",
                tone === "success"
                  ? "bg-state-success"
                  : tone === "warning"
                    ? "bg-state-warning"
                    : tone === "danger"
                      ? "bg-state-danger"
                      : "bg-line",
              )}
            />
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono font-medium text-fg">#{a.attempt}</span>
              <Badge tone={tone} dot>
                {a.outcome}
              </Badge>
              {a.status_code ? (
                <span className="rounded bg-pressed px-1.5 py-0.5 font-mono text-2xs text-fg-secondary">
                  {a.status_code}
                </span>
              ) : null}
              <span className="font-mono text-2xs text-fg-tertiary">{a.latency_ms} ms</span>
              <span className="ml-auto text-2xs text-fg-tertiary">
                <Time ts={unixSeconds(a.at)} now={unixSeconds(now)} />
              </span>
            </div>
            {a.error ? (
              <p className="rounded-md border border-line-subtle bg-page/60 px-2.5 py-1.5 font-mono text-2xs break-all text-fg-secondary">
                {a.error}
              </p>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
