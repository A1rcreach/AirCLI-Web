import { BellOff } from "lucide-react";
import * as m from "motion/react-m";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { KpiTile } from "../../components/visual";
import { SPRING_SNAPPY } from "../../primitive/motion";
import { Badge } from "../../components/base/Badge";
import { ActionButton } from "../../components/composite/ActionButton";
import { EmptyState } from "../../components/composite/EmptyState";
import { TemplateNotice } from "../identity/public";
import { useNow } from "../../primitive/time";
import { useInbox } from "./inbox-context";
import { NotificationRow } from "./NotificationRow";

/** /notifications：紧凑收件箱页头 + 高密度通知流；默认角色升级提示固定在最上方。 */
export function NotificationsPage() {
  const { t } = useI18n();
  const now = useNow();
  const { state, store } = useInbox();
  const title = t("module.notifications");
  return (
    <PageScaffold
      title={title}
      description={t("module.notifications.desc")}
      eyebrow={t("nav.global.governance")}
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
      <div className="flex flex-col gap-3">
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
          />
          <KpiTile
            label={t("inbox.summary", { unread: state.unread, total: state.items.length })}
            value={state.unread}
            tone={state.unread > 0 ? "warning" : "success"}
            icon="alerts"
            iconTinted
            meter={state.items.length > 0 ? { value: (state.unread / state.items.length) * 100, tone: state.unread > 0 ? "warning" : "success" } : undefined}
          />
          <KpiTile
            label={t("inbox.readAll")}
            value={Math.max(0, state.items.length - state.unread)}
            tone="success"
            icon="uptime"
            iconTinted
          />
        </m.section>
        {state.items.length === 0 ? (
          <EmptyState
            icon={<BellOff className="size-5" />}
            title={state.loaded ? t("inbox.empty") : t("access.pending")}
            description={state.loaded ? t("module.notifications.desc") : undefined}
          />
        ) : (
          <ul className="stagger flex flex-col gap-1.5">
            {state.items.map((n) => (
              <NotificationRow key={n.id} n={n} now={now} onRead={() => void store.read([n.id])} />
            ))}
          </ul>
        )}
      </div>
    </PageScaffold>
  );
}
