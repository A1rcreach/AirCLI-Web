import { Check, CheckCheck, MessageSquareText, Tag } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Kbd } from "../../components/base/Kbd";
import {
  CopyInlineButton,
  QueueDrawer,
  QueueFacts,
  QueueFieldList,
  QueueSection,
  type QueueStepperProps,
} from "../../components/composite/QueueDetail";
import { unixSeconds } from "../../primitive/time";
import type { Notification } from "./source";
import { topicLabel } from "./topic";

/** 通知详情纯浮层抽屉：无框套框、完整正文与来源上下文、支持 J/K 切换与 M 键已读。 */
export function NotificationDetailDrawer({
  notification: n,
  onClose,
  onRead,
  stepper,
}: {
  notification: Notification | null;
  onClose: () => void;
  onRead: (id: number) => void;
  stepper: QueueStepperProps;
}) {
  const { t, text, format } = useI18n();
  const body = n ? text(n.body) : "";
  const isCritical = n?.severity === "critical";

  return (
    <QueueDrawer
      open={n !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={n ? text(n.title) : t("inbox.title")}
      eyebrow={
        n ? (
          <>
            <span>{topicLabel(n.topic, t)}</span>
            <span aria-hidden>·</span>
            <span>{n.topic}</span>
            {n.count > 1 ? (
              <>
                <span aria-hidden>·</span>
                <span>×{n.count}</span>
              </>
            ) : null}
          </>
        ) : undefined
      }
      badge={
        n ? (
          <>
            {isCritical ? (
              <Badge tone="danger" dot={!n.read}>
                {t("inbox.severity.critical")}
              </Badge>
            ) : null}
            <Badge tone={n.read ? "neutral" : "info"} dot={!n.read}>
              {n.read ? t("inbox.status.read") : t("inbox.status.unread")}
            </Badge>
          </>
        ) : null
      }
      stepper={stepper}
      extraHint={
        <span className="inline-flex items-center gap-1">
          <Kbd>M</Kbd>
          <span>{t("inbox.detail.hintMarkRead")}</span>
        </span>
      }
      footerActions={
        n ? (
          <Button
            size="sm"
            variant={n.read ? "ghost" : "primary"}
            disabled={n.read}
            icon={n.read ? <CheckCheck aria-hidden className="size-3.5" /> : <Check aria-hidden className="size-3.5" />}
            onClick={() => onRead(n.id)}
          >
            {n.read ? t("inbox.status.read") : t("inbox.markRead")}
          </Button>
        ) : undefined
      }
    >
      {n ? (
        <>
          <QueueFacts
            items={[
              {
                label: t("inbox.detail.lastAt"),
                value: format.dateTime(unixSeconds(n.lastAt), { seconds: true }),
                mono: true,
              },
              {
                label: t("inbox.node"),
                value: n.nodeId || "—",
                mono: Boolean(n.nodeId),
              },
              {
                label: t("inbox.detail.subject"),
                value: n.subject,
                mono: true,
                copyValue: n.subject,
              },
              {
                label: t("inbox.detail.count"),
                value: `×${n.count}`,
                mono: true,
              },
            ]}
          />

          {body ? (
            <QueueSection
              title={t("inbox.detail.body")}
              icon={<MessageSquareText aria-hidden />}
              aside={<CopyInlineButton value={body} withLabel />}
              borderTop={false}
            >
              <p className="whitespace-pre-wrap break-words rounded-lg bg-inset/65 px-3.5 py-3 text-sm leading-relaxed text-fg">
                {body}
              </p>
            </QueueSection>
          ) : null}

          <QueueSection title={t("inbox.detail.meta")} icon={<Tag aria-hidden />}>
            <QueueFieldList
              items={[
                { label: t("inbox.title"), value: topicLabel(n.topic, t) },
                { label: t("inbox.detail.topic"), value: n.topic, mono: true, copyValue: n.topic },
                { label: t("inbox.detail.subject"), value: n.subject, mono: true, copyValue: n.subject },
                { label: t("inbox.node"), value: n.nodeId || null, mono: true },
              ]}
            />
          </QueueSection>
        </>
      ) : null}
    </QueueDrawer>
  );
}
