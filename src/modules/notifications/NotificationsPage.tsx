import { BellOff } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { ActionButton } from "../../components/composite/ActionButton";
import { EmptyState } from "../../components/composite/EmptyState";
import { TemplateNotice } from "../identity/TemplateNotice";
import { useNow } from "../../primitive/time";
import { useInbox } from "./inbox-context";
import { NotificationRow } from "./NotificationRow";

/** /notifications：站内收件箱。与顶栏铃铛共用一个状态；默认角色升级提示固定在最上方。 */
export function NotificationsPage() {
  const { t } = useI18n();
  const now = useNow();
  const { state, store } = useInbox();
  const title = t("module.notifications");
  return (
    <PageScaffold
      title={title}
      description={t("module.notifications.desc")}
      eyebrow={t("nav.group.observe")}
      regionLabel={title}
      meta={<span className="font-mono text-xs text-fg-tertiary">{t("inbox.summary", { unread: state.unread, total: state.items.length })}</span>}
      actions={
        <ActionButton op="notify.read_all" onRun={() => void store.readAll()}>
          {t("inbox.readAll")}
        </ActionButton>
      }
    >
      <TemplateNotice placement="inbox" />
      {state.items.length === 0 ? (
        <EmptyState
          icon={<BellOff className="size-5" />}
          title={state.loaded ? t("inbox.empty") : t("access.pending")}
        />
      ) : (
        <ul className="stagger flex flex-col gap-2">
          {state.items.map((n) => (
            <NotificationRow key={n.id} n={n} now={now} onRead={() => void store.read([n.id])} />
          ))}
        </ul>
      )}
    </PageScaffold>
  );
}
