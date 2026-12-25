import { clsx } from "clsx";
import { TriangleAlert } from "lucide-react";

interface HostCapabilityNoticeProps {
  /** 温和提示（快照过期或未上报）或明确不可用原因；为空时不渲染，确保就绪态零视觉噪音 */
  message: string | undefined;
  /** blocked 表示明确不可用提示；stale 表示快照过期/未上报的温和核对提示 */
  tone?: "stale" | "blocked";
  className?: string;
}

/**
 * 主机能力预判提示条：仅在快照过期/未上报或需要页级说明时克制呈现，就绪态返回 null。
 */
export function HostCapabilityNotice({ message, tone = "stale", className }: HostCapabilityNoticeProps) {
  if (!message) return null;
  return (
    <p
      role={tone === "blocked" ? "alert" : "status"}
      data-host-cap-notice={tone}
      className={clsx(
        "flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs text-fg-secondary",
        tone === "blocked"
          ? "border-state-danger/35 bg-state-danger-soft/45"
          : "border-state-warning/35 bg-state-warning-soft/45",
        className,
      )}
    >
      <TriangleAlert
        aria-hidden
        className={clsx("size-3.5 shrink-0", tone === "blocked" ? "text-state-danger" : "text-state-warning")}
      />
      <span>{message}</span>
    </p>
  );
}
