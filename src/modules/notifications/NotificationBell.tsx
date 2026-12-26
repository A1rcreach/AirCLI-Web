import { Popover } from "radix-ui";
import { useState } from "react";
import { clsx } from "clsx";
import { ArrowRight, Bell, CheckCheck } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { describeCause, useAvailability } from "../../access";
import { Tooltip } from "../../components/base/Tooltip";
import { AppLink, useCurrentRoute, useNavigation } from "../../navigation";
import { useNow } from "../../primitive/time";
import { useInbox } from "./inbox-context";
import { NotificationRow } from "./NotificationRow";

const PREVIEW = 6;

/** 顶栏通知入口：铃铛 + 未读数，弹层支持全部/未读切换、单条跳转与一键已读；与 /notifications 共用收件箱状态。 */
export function NotificationBell() {
  const i18n = useI18n();
  const { t } = i18n;
  const now = useNow();
  const { state, store } = useInbox();
  const a = useAvailability("notify.list");
  const { pathname } = useCurrentRoute();
  const { navigate } = useNavigation();
  // 弹层记住打开时的路径：跳转后（包括点“查看全部”）自然收起
  const [openAt, setOpenAt] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const open = openAt === pathname;
  const label = state.unread > 0 ? t("inbox.bellUnread", { count: state.unread }) : t("inbox.bell");

  if (a.state === "unavailable") {
    const reason = describeCause(a.cause, i18n);
    return (
      <Tooltip content={reason} side="bottom">
        <button
          type="button"
          aria-label={t("inbox.bell")}
          aria-disabled="true"
          aria-description={reason}
          className="inline-flex size-8 cursor-not-allowed items-center justify-center rounded-sm text-fg-disabled"
        >
          <Bell aria-hidden className="size-4" />
        </button>
      </Tooltip>
    );
  }

  const filtered = filter === "unread" ? state.items.filter((n) => !n.read) : state.items;
  const shown = filtered.slice(0, PREVIEW);

  return (
    <Popover.Root open={open} onOpenChange={(o) => setOpenAt(o ? pathname : null)}>
      <Tooltip content={label} side="bottom">
        <Popover.Trigger
          aria-label={label}
          className="relative inline-flex size-8 items-center justify-center rounded-sm text-fg-tertiary transition-colors duration-fast hover:bg-hover hover:text-fg"
        >
          <Bell aria-hidden className="size-4" />
          {state.unread > 0 ? (
            <span
              aria-hidden
              data-state="unread"
              className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center gap-0.5 rounded-full bg-accent px-1 font-mono text-2xs font-semibold leading-none tabular-nums text-fg-on-accent shadow-[0_0_12px_var(--brand-star-glow)]"
            >
              {state.unread > 99 ? "99+" : state.unread}
            </span>
          ) : null}
        </Popover.Trigger>
      </Tooltip>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          aria-label={t("inbox.title")}
          data-surface="overlay"
          className="material-overlay border-transparent z-(--z-popover) flex w-[min(420px,calc(100vw-24px))] flex-col overflow-hidden rounded-xl animate-pop-in"
        >
          <header className="flex items-center justify-between gap-2 border-b border-line-subtle bg-(image:--card-head-bg) px-4 py-3">
            <div className="flex items-center gap-2">
              <p className="type-label text-fg">{t("inbox.title")}</p>
              {state.unread > 0 ? (
                <span className="rounded-full bg-accent/15 px-1.5 py-0.5 font-mono text-2xs font-medium tabular-nums text-accent-fg">
                  {state.unread}
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-md border border-line-subtle bg-inset/60 p-0.5 text-2xs">
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  className={clsx(
                    "rounded-xs px-2 py-0.5 transition-colors",
                    filter === "all" ? "bg-selected font-medium text-fg" : "text-fg-tertiary hover:text-fg",
                  )}
                >
                  {t("inbox.filter.all")}
                </button>
                <button
                  type="button"
                  onClick={() => setFilter("unread")}
                  className={clsx(
                    "rounded-xs px-2 py-0.5 transition-colors",
                    filter === "unread" ? "bg-selected font-medium text-fg" : "text-fg-tertiary hover:text-fg",
                  )}
                >
                  {t("inbox.filter.unread")}
                </button>
              </div>
              <Tooltip content={t("inbox.readAll")} side="bottom">
                <button
                  type="button"
                  aria-label={t("inbox.readAll")}
                  disabled={state.unread === 0}
                  onClick={() => void store.readAll()}
                  className={clsx(
                    "grid size-7 place-items-center rounded-md transition-colors",
                    state.unread === 0
                      ? "cursor-not-allowed text-fg-disabled"
                      : "text-fg-secondary hover:bg-hover hover:text-fg",
                  )}
                >
                  <CheckCheck aria-hidden className="size-3.5" />
                </button>
              </Tooltip>
            </div>
          </header>

          <ul className="flex max-h-[min(420px,60dvh)] flex-col divide-y divide-line-subtle overflow-y-auto overscroll-contain">
            {shown.length === 0 ? (
              <li className="px-4 py-10 text-center text-sm text-fg-tertiary">
                {filter === "unread" ? t("inbox.emptyUnread") : t("inbox.empty")}
              </li>
            ) : null}
            {shown.map((n) => (
              <NotificationRow
                key={n.id}
                n={n}
                now={now}
                compact
                onSelect={() => {
                  setOpenAt(null);
                  void navigate({ to: "/notifications" });
                }}
                onRead={() => void store.read([n.id])}
              />
            ))}
          </ul>

          <footer className="flex items-center justify-between gap-2 border-t border-line-subtle bg-(--table-head-bg) px-4 py-2.5">
            <span className="font-mono text-2xs tabular-nums text-fg-tertiary">
              {filtered.length > 0 ? t("inbox.bell.showing", { shown: shown.length, total: filtered.length }) : ""}
            </span>
            <AppLink
              to="/notifications"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent-fg underline-offset-4 hover:underline"
            >
              <span>{t("inbox.viewAll")}</span>
              <ArrowRight aria-hidden className="size-3" />
            </AppLink>
          </footer>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
