import { useMemo, useState } from "react";
import { BellOff } from "lucide-react";
import { clsx } from "clsx";
import * as m from "motion/react-m";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { KpiTile } from "../../components/visual";
import { SPRING_SNAPPY } from "../../primitive/motion";
import { Badge } from "../../components/base/Badge";
import { Kbd } from "../../components/base/Kbd";
import { ActionButton } from "../../components/composite/ActionButton";
import { EmptyState } from "../../components/composite/EmptyState";
import { QueueKeyHintBar } from "../../components/composite/QueueDetail";
import { useQueueNavigation } from "../../components/composite/use-queue-navigation";
import { TemplateNotice } from "../identity/public";
import { useNow } from "../../primitive/time";
import { useInbox } from "./inbox-context";
import { NotificationDetailDrawer } from "./NotificationDetailDrawer";
import { NotificationRow } from "./NotificationRow";

/** /notifications：紧凑收件箱页头 + 单层通透通知队列 + 纯浮层详情抽屉与 J/K/M 键盘巡检。 */
export function NotificationsPage() {
  const { t } = useI18n();
  const now = useNow();
  const { state, store } = useInbox();
  const title = t("module.notifications");
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const visible = useMemo(
    () => (filter === "unread" ? state.items.filter((n) => !n.read) : state.items),
    [state.items, filter],
  );
  const selected = useMemo(
    () => (selectedId !== null ? (visible.find((n) => n.id === selectedId) ?? state.items.find((n) => n.id === selectedId) ?? null) : null),
    [visible, state.items, selectedId],
  );

  const nav = useQueueNavigation({
    id: "notifications.inbox",
    items: visible,
    getKey: (n) => String(n.id),
    activeKey: selected ? String(selected.id) : null,
    onActivate: (n) => setSelectedId(n.id),
    onDeactivate: () => setSelectedId(null),
    actionKey: {
      key: "m",
      run: (n) => {
        if (!n.read) void store.read([n.id]);
      },
    },
  });

  return (
    <PageScaffold
      title={title}
      description={t("module.notifications.desc")}
      regionLabel={title}
      meta={
        <Badge tone={state.unread > 0 ? "info" : "neutral"} dot={state.unread > 0}>
          {t("inbox.summary", { unread: state.unread, total: state.items.length })}
        </Badge>
      }
      actions={
        <ActionButton op="notify.read_all" onRun={() => void store.readAll()}>
          {t("inbox.readAll")}
        </ActionButton>
      }
    >
      <div className="flex flex-col gap-3.5">
        <TemplateNotice placement="inbox" />
        <m.section
          aria-label={title}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING_SNAPPY}
          className="grid grid-cols-2 gap-2.5 narrow:grid-cols-3"
        >
          <KpiTile
            label={t("module.notifications")}
            value={state.items.length}
            icon="audit"
            iconTinted
            active={filter === "all"}
            onClick={() => setFilter("all")}
          />
          <KpiTile
            label={t("inbox.filter.unread")}
            value={state.unread}
            tone={state.unread > 0 ? "warning" : "success"}
            icon="alerts"
            iconTinted
            active={filter === "unread"}
            onClick={() => setFilter("unread")}
            meter={
              state.items.length > 0
                ? { value: (state.unread / state.items.length) * 100, tone: state.unread > 0 ? "warning" : "success" }
                : undefined
            }
          />
          <KpiTile
            label={t("inbox.readCount")}
            value={Math.max(0, state.items.length - state.unread)}
            tone="success"
            icon="uptime"
            iconTinted
          />
        </m.section>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-md border border-line-subtle bg-inset/60 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={clsx(
                "rounded-xs px-2.5 py-1 transition-colors",
                filter === "all" ? "bg-selected font-medium text-fg" : "text-fg-tertiary hover:text-fg",
              )}
            >
              {t("inbox.filter.all")} · <span className="font-mono tabular-nums">{state.items.length}</span>
            </button>
            <button
              type="button"
              onClick={() => setFilter("unread")}
              className={clsx(
                "rounded-xs px-2.5 py-1 transition-colors",
                filter === "unread" ? "bg-selected font-medium text-fg" : "text-fg-tertiary hover:text-fg",
              )}
            >
              {t("inbox.filter.unread")} · <span className="font-mono tabular-nums">{state.unread}</span>
            </button>
          </div>
          {visible.length > 0 ? (
            <QueueKeyHintBar
              extra={
                <span className="inline-flex items-center gap-1">
                  <Kbd>M</Kbd>
                  <span>{t("inbox.detail.hintMarkRead")}</span>
                </span>
              }
            />
          ) : null}
        </div>

        {visible.length === 0 ? (
          <EmptyState
            icon={<BellOff className="size-5" />}
            title={
              state.loaded
                ? filter === "unread"
                  ? t("inbox.emptyUnread")
                  : t("inbox.empty")
                : t("access.pending")
            }
            description={state.loaded && filter === "all" ? t("module.notifications.desc") : undefined}
          />
        ) : (
          <ul className="overflow-hidden rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) shadow-(--card-shadow) divide-y divide-line-subtle">
            {visible.map((n) => (
              <NotificationRow
                key={n.id}
                n={n}
                now={now}
                selected={selected?.id === n.id}
                focused={nav.focusedKey === String(n.id)}
                onSelect={() => setSelectedId(n.id)}
                onRead={() => void store.read([n.id])}
              />
            ))}
          </ul>
        )}
      </div>

      <NotificationDetailDrawer
        notification={selected}
        onClose={() => setSelectedId(null)}
        onRead={(id) => void store.read([id])}
        stepper={{
          index: nav.activeIndex,
          total: nav.total,
          hasPrev: nav.hasPrev,
          hasNext: nav.hasNext,
          onPrev: nav.goPrev,
          onNext: nav.goNext,
        }}
      />
    </PageScaffold>
  );
}
