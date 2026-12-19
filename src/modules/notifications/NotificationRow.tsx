import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";
import { Time } from "../../components/composite/Time";
import type { Notification } from "./source";
import { topicLabel } from "./topic";

const TONE = { info: "bg-accent-fg", warning: "bg-state-warning", error: "bg-state-danger" } as const;

/** 一条通知：未读带强调点；手机上“标为已读”始终可见（没有 hover）。 */
export function NotificationRow({ n, now, compact, onRead }: { n: Notification; now: number; compact?: boolean; onRead: () => void }) {
  const { t, text } = useI18n();
  const body = text(n.body);
  return (
    <li
      className={clsx(
        "group flex gap-3 rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) shadow-(--card-shadow) transition-colors duration-fast",
        compact ? "px-2.5 py-2" : "px-3.5 py-2.5",
        n.read ? "opacity-75" : "hairline-top border-accent/30 bg-[color-mix(in_oklab,var(--color-accent)_8%,var(--card-bg))]",
      )}
    >
      <span aria-hidden className={clsx("mt-1.5 size-2 shrink-0 rounded-full", n.read ? "bg-line" : clsx(TONE[n.severity], "animate-breathe shadow-[0_0_10px_currentColor]"))} />
      <div className="min-w-0 flex-1">
        <p className={clsx("text-sm", n.read ? "text-fg-secondary" : "font-medium text-fg", compact && "truncate")}>
          {text(n.title)}
          {n.count > 1 ? <span className="ml-1.5 font-mono text-2xs text-fg-tertiary">×{n.count}</span> : null}
        </p>
        {!compact && body ? <p className="mt-1 text-sm text-fg-secondary">{body}</p> : null}
        <p className="mt-1 text-2xs text-fg-tertiary">
          <span title={n.topic}>{topicLabel(n.topic, t)}</span> · <span className="font-mono">{n.subject}</span> · <Time ts={n.lastAt} now={now} />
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
