import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";
import { Badge } from "../../components/base/Badge";
import { Time } from "../../components/composite/Time";
import { severityDotClass } from "../../primitive/status";
import type { Notification } from "./source";
import { topicLabel } from "./topic";
import { unixSeconds } from "../../primitive/time";

/** 一条通知：未读带强调点；critical 附克制微徽标；存在 nodeId 时展示来源节点标识；手机上“标为已读”始终可见。 */
export function NotificationRow({ n, now, compact, onRead }: { n: Notification; now: number; compact?: boolean; onRead: () => void }) {
  const { t, text } = useI18n();
  const body = text(n.body);
  const isCritical = n.severity === "critical";
  return (
    <li
      className={clsx(
        "group flex gap-3 transition-colors duration-fast",
        compact
          ? // 弹层内的紧凑行：不做卡片描边与投影（避免浮层里框套框），行间只用细分隔线，未读以轻色调底衬提示
            clsx(
              "rounded-md px-2.5 py-2 hover:bg-hover",
              n.read ? "opacity-75" : "bg-(image:--overlay-row-unread-bg)",
            )
          : clsx(
              "rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) px-3.5 py-2.5 shadow-(--card-shadow)",
              n.read ? "opacity-75" : "hairline-top border-accent/30 bg-[color-mix(in_oklab,var(--color-accent)_8%,var(--card-bg))]",
            ),
      )}
    >
      <span
        aria-hidden
        className={clsx(
          "mt-1.5 size-2 shrink-0 rounded-full",
          n.read ? "bg-line" : clsx(severityDotClass(n.severity), "animate-breathe"),
        )}
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className={clsx("text-sm", n.read ? "text-fg-secondary" : "font-medium text-fg", compact && "truncate")}>
            {text(n.title)}
            {n.count > 1 ? <span className="ml-1.5 font-mono text-2xs text-fg-tertiary">×{n.count}</span> : null}
          </p>
          {isCritical ? (
            <Badge tone="danger" dot={!n.read}>
              {t("inbox.severity.critical")}
            </Badge>
          ) : null}
        </div>
        {!compact && body ? <p className="mt-1 text-sm text-fg-secondary">{body}</p> : null}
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
          <span className="font-mono">{n.subject}</span>
          <span aria-hidden>·</span>
          <Time ts={unixSeconds(n.lastAt)} now={unixSeconds(now)} />
        </p>
      </div>
      {n.read ? null : (
        <button
          type="button"
          onClick={onRead}
          className="self-start whitespace-nowrap rounded-md px-2 py-1.5 text-xs text-fg-secondary transition-colors hover:bg-hover hover:text-fg narrow:opacity-0 narrow:group-hover:opacity-100 narrow:focus-visible:opacity-100"
        >
          {t("inbox.markRead")}
        </button>
      )}
    </li>
  );
}
