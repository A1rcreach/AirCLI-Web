import { Popover } from "radix-ui";
import { useState } from "react";
import { clsx } from "clsx";
import { Bell } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { describeCause, useAvailability } from "../../access";
import { Tooltip } from "../../components/base/Tooltip";
import { AppLink, useCurrentRoute } from "../../routing";
import { useNow } from "../../primitive/time";
import { useInbox } from "./inbox-context";
import { NotificationRow } from "./NotificationRow";

const PREVIEW = 5;

/** 顶栏通知入口：铃铛 + 未读数，弹层列出最近几条；与 /notifications 页共用同一个收件箱状态。 */
export function NotificationBell() {
  const i18n = useI18n();
  const { t } = i18n;
  const now = useNow();
  const { state, store } = useInbox();
  const a = useAvailability("notify.list");
  const { pathname } = useCurrentRoute();
  // 弹层记住打开时的路径：跳转后（包括点“查看全部”）自然收起
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;
  const label = state.unread > 0 ? t("inbox.bellUnread", { count: state.unread }) : t("inbox.bell");
  if (a.state === "unavailable") {
    const reason = describeCause(a.cause, i18n);
    return (
      <Tooltip content={reason} side="bottom">
        <button type="button" aria-label={t("inbox.bell")} aria-disabled="true" aria-description={reason} className="inline-flex size-8 cursor-not-allowed items-center justify-center rounded-sm text-fg-disabled">
          <Bell aria-hidden className="size-4" />
        </button>
      </Tooltip>
    );
  }
  return (
    <Popover.Root open={open} onOpenChange={(o) => setOpenAt(o ? pathname : null)}>
      <Tooltip content={label} side="bottom">
        <Popover.Trigger aria-label={label} className="relative inline-flex size-8 items-center justify-center rounded-sm text-fg-tertiary transition-colors duration-fast hover:bg-hover hover:text-fg">
          <Bell aria-hidden className="size-4" />
          {state.unread > 0 ? (
            <span
              aria-hidden
              data-state="unread"
              className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center gap-0.5 rounded-full bg-accent px-1 font-mono text-2xs font-semibold leading-none text-fg-on-accent shadow-[0_0_12px_var(--brand-star-glow)]"
            >
              {state.unread > 99 ? "99+" : state.unread}
            </span>
          ) : null}
        </Popover.Trigger>
      </Tooltip>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} collisionPadding={12} aria-label={t("inbox.title")} data-surface="overlay" className="material-overlay border-transparent z-(--z-popover) flex w-96 flex-col overflow-hidden rounded-xl animate-pop-in">
          <div className="flex items-center justify-between border-b border-line-subtle px-4 py-2.5">
            <p className="type-label text-fg">{t("inbox.title")}</p>
            <button type="button" disabled={state.unread === 0} onClick={() => void store.readAll()} className={clsx("text-xs", state.unread === 0 ? "text-fg-disabled" : "text-accent-fg hover:underline")}>
              {t("inbox.readAll")}
            </button>
          </div>
          <ul className="flex max-h-96 flex-col divide-y divide-line-subtle overflow-y-auto overscroll-contain p-1.5">
            {state.items.length === 0 ? <li className="px-3 py-8 text-center text-sm text-fg-tertiary">{t("inbox.empty")}</li> : null}
            {state.items.slice(0, PREVIEW).map((n) => (
              <NotificationRow key={n.id} n={n} now={now} compact onRead={() => void store.read([n.id])} />
            ))}
          </ul>
          <div className="border-t border-line-subtle px-4 py-2 text-right">
            <AppLink to="/notifications" className="text-xs text-accent-fg underline-offset-4 hover:underline">
              {t("inbox.viewAll")}
            </AppLink>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
