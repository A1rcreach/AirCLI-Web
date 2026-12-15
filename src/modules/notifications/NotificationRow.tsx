import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";
import { Time } from "../../components/composite/Time";
import type { Notification } from "./source";
import { topicLabel } from "./topic";

const TONE = { info: "bg-accent-fg", warning: "bg-state-warning", error: "bg-state-danger" } as const;

/** 一条通知：未读带强调点；点“标为已读”只改本条。 */
export function NotificationRow({ n, now, compact, onRead }: { n: Notification; now: number; compact?: boolean; onRead: () => void }) {
  const { t, text } = useI18n();
  const body = text(n.body);
  return (
    <li className={clsx("group flex gap-3 rounded-md", compact ? "px-2.5 py-2" : "px-4 py-3", n.read ? "opacity-70" : "bg-[color-mix(in_oklab,var(--color-accent)_6%,transparent)]")}>
      <span aria-hidden className={clsx("mt-1.5 size-1.5 shrink-0 rounded-full", n.read ? "bg-line" : TONE[n.severity])} />
      <div className="min-w-0 flex-1">
        <p className={clsx("truncate text-sm", n.read ? "text-fg-secondary" : "font-medium text-fg")}>
          {text(n.title)}
          {n.count > 1 ? <span className="ml-1.5 font-mono text-2xs text-fg-tertiary">×{n.count}</span> : null}
        </p>
        {!compact && body ? <p className="mt-0.5 text-sm text-fg-secondary">{body}</p> : null}
        <p className="mt-0.5 text-2xs text-fg-tertiary">
          <span title={n.topic}>{topicLabel(n.topic, t)}</span> · <span className="font-mono">{n.subject}</span> · <Time ts={n.lastAt} now={now} />
        </p>
      </div>
      {n.read ? null : (
        <button type="button" onClick={onRead} className="self-start whitespace-nowrap rounded-sm px-1.5 py-0.5 text-xs text-fg-tertiary opacity-0 transition-opacity hover:bg-hover hover:text-fg focus-visible:opacity-100 group-hover:opacity-100">
          {t("inbox.markRead")}
        </button>
      )}
    </li>
  );
}
