import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";
import type { Notification } from "./source";

const TONE = { info: "bg-accent-fg", warn: "bg-state-warning", error: "bg-state-danger" } as const;

/** 一条通知：未读带强调点；点“标为已读”只改本条。 */
export function NotificationRow({ n, compact, onRead }: { n: Notification; compact?: boolean; onRead: () => void }) {
  const { t, locale } = useI18n();
  const when = new Date(n.lastAt * 1000).toLocaleString(locale, { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  return (
    <li className={clsx("group flex gap-3 rounded-md", compact ? "px-2.5 py-2" : "px-4 py-3", n.read ? "opacity-70" : "bg-[color-mix(in_oklab,var(--color-accent)_6%,transparent)]")}>
      <span aria-hidden className={clsx("mt-1.5 size-1.5 shrink-0 rounded-full", n.read ? "bg-line" : TONE[n.severity])} />
      <div className="min-w-0 flex-1">
        <p className={clsx("truncate text-sm", n.read ? "text-fg-secondary" : "font-medium text-fg")}>
          {n.title}
          {n.count > 1 ? <span className="ml-1.5 font-mono text-[11px] text-fg-tertiary">×{n.count}</span> : null}
        </p>
        {!compact && n.body ? <p className="mt-0.5 text-sm text-fg-secondary">{n.body}</p> : null}
        <p className="mt-0.5 font-mono text-[11px] text-fg-tertiary">
          {n.topic} · {n.subject} · {when}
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
