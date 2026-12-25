import { Check } from "lucide-react";
import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";
import { Badge } from "../../components/base/Badge";
import { Tooltip } from "../../components/base/Tooltip";
import { Time } from "../../components/composite/Time";
import { severityDotClass } from "../../primitive/status";
import type { Notification } from "./source";
import { topicLabel } from "./topic";
import { unixSeconds } from "../../primitive/time";

/** 一条通知：铃铛弹层与收件箱列表共用；未读带状态点与轻左侧光带，无嵌套卡片边框。 */
export function NotificationRow({
  n,
  now,
  compact,
  selected = false,
  focused = false,
  onSelect,
  onRead,
}: {
  n: Notification;
  now: number;
  compact?: boolean;
  selected?: boolean;
  focused?: boolean;
  onSelect?: () => void;
  onRead: () => void;
}) {
  const { t, text } = useI18n();
  const body = text(n.body);
  const isCritical = n.severity === "critical";

  return (
    <li
      data-queue-row={compact ? undefined : String(n.id)}
      data-queue-focused={!compact && focused && !selected ? "true" : undefined}
      aria-selected={onSelect ? selected : undefined}
      onClick={onSelect}
      className={clsx(
        "group relative flex items-start gap-3 transition-colors duration-fast",
        onSelect && "cursor-pointer",
        compact
          ? clsx(
              "px-3.5 py-2.5 hover:bg-hover",
              n.read ? "opacity-75" : "bg-selected/25",
            )
          : clsx(
              "px-4 py-3 hover:bg-hover",
              n.read && !selected ? "opacity-75" : "bg-transparent",
              !n.read && !selected && !focused && "bg-selected/20",
              focused && !selected && "bg-hover/75 shadow-[inset_2px_0_0_var(--color-focus)]",
              selected && "bg-selected shadow-[inset_2px_0_0_var(--color-accent)]",
            ),
      )}
    >
      <span
        aria-hidden
        className={clsx(
          "mt-1.5 size-2 shrink-0 rounded-full",
          n.read ? "bg-line" : severityDotClass(n.severity),
        )}
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className={clsx("text-sm leading-snug", n.read ? "text-fg-secondary" : "font-medium text-fg", compact && "truncate")}>
            {text(n.title)}
            {n.count > 1 ? (
              <span className="ml-1.5 font-mono text-2xs tabular-nums text-fg-tertiary">×{n.count}</span>
            ) : null}
          </p>
          {isCritical ? (
            <Badge tone="danger" dot={!n.read}>
              {t("inbox.severity.critical")}
            </Badge>
          ) : null}
        </div>
        {body ? (
          <p
            className={clsx(
              "mt-0.5 text-xs leading-relaxed text-fg-secondary",
              compact ? "line-clamp-1 text-fg-tertiary" : "line-clamp-2",
            )}
          >
            {body}
          </p>
        ) : null}
        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-2xs text-fg-tertiary">
          <span title={n.topic}>{topicLabel(n.topic, t)}</span>
          {n.nodeId ? (
            <>
              <span aria-hidden>·</span>
              <span className="rounded bg-pressed px-1 py-0.5 font-mono text-fg-secondary" title={t("inbox.node")}>
                {n.nodeId}
              </span>
            </>
          ) : null}
          <span aria-hidden>·</span>
          <span className="max-w-44 truncate font-mono">{n.subject}</span>
          <span aria-hidden>·</span>
          <Time ts={unixSeconds(n.lastAt)} now={unixSeconds(now)} className="tabular-nums" />
        </p>
      </div>
      {n.read ? null : compact ? (
        <Tooltip content={t("inbox.markRead")} side="left">
          <button
            type="button"
            aria-label={t("inbox.markRead")}
            onClick={(e) => {
              e.stopPropagation();
              onRead();
            }}
            className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md text-fg-tertiary transition-colors hover:bg-hover hover:text-fg narrow:opacity-0 narrow:group-hover:opacity-100 narrow:focus-visible:opacity-100"
          >
            <Check aria-hidden className="size-3.5" />
          </button>
        </Tooltip>
      ) : (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRead();
          }}
          className="self-start whitespace-nowrap rounded-md px-2 py-1 text-xs text-fg-secondary transition-colors hover:bg-hover hover:text-fg narrow:opacity-0 narrow:group-hover:opacity-100 narrow:focus-visible:opacity-100"
        >
          {t("inbox.markRead")}
        </button>
      )}
    </li>
  );
}
