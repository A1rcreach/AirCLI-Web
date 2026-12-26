import { FileText, FolderTree, ShieldAlert, ShieldCheck } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { tKey } from "../../i18n/locale";
import { Badge, type BadgeTone } from "../../components/base/Badge";
import { Kbd } from "../../components/base/Kbd";
import {
  CopyInlineButton,
  QueueDrawer,
  QueueFacts,
  QueueFieldList,
  QueueSection,
  type QueueStepperProps,
} from "../../domain-ui/composite/QueueDetail";
import { AppLink, useCurrentHostId } from "../../navigation";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { modeText } from "./model";
import { useFindingKindLabel, useRuleLabel } from "./labels";
import type { Finding, ItemCategory, MonitorItem } from "./source";

const CATEGORY_TONE: Record<string, BadgeTone> = {
  service: "success",
  explained: "info",
  unregistered: "warning",
  group: "neutral",
  ignored: "neutral",
};

/** 发现异常条目详情浮层抽屉 */
export function FindingDetailDrawer({
  finding,
  onClose,
  stepper,
}: {
  finding: Finding | null;
  onClose: () => void;
  stepper: QueueStepperProps;
}) {
  const { t, format } = useI18n();
  const now = useNow();
  const kindLabel = useFindingKindLabel();

  return (
    <QueueDrawer
      open={finding !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={finding ? kindLabel(finding.kind) : t("monitor.view.findings")}
      eyebrow={finding ? `${t("monitor.view.findings")} · #${finding.id}` : undefined}
      badge={
        finding ? (
          <>
            <Badge tone={finding.severity === "warning" ? "warning" : "info"} dot>
              {finding.severity === "warning"
                ? t("monitor.severity.warning")
                : finding.severity === "info"
                  ? t("monitor.severity.info")
                  : finding.severity}
            </Badge>
            {finding.resolvedAt ? (
              <Badge tone="success">
                {t("monitor.resolved", { when: format.relative(unixSeconds(finding.resolvedAt), now) })}
              </Badge>
            ) : (
              <Badge tone="neutral" dot live>
                {t("monitor.state.openOne")}
              </Badge>
            )}
          </>
        ) : null
      }
      stepper={stepper}
      extraHint={
        <span className="inline-flex items-center gap-1">
          <Kbd>C</Kbd>
          <span>{t("common.copy")}</span>
        </span>
      }
    >
      {finding ? (
        <>
          <div className="flex items-start justify-between gap-2 rounded-lg bg-inset/70 px-3.5 py-2.5">
            <span className="min-w-0 break-all font-mono text-xs leading-5 text-fg">{finding.subject}</span>
            <CopyInlineButton value={finding.subject} withLabel />
          </div>

          <QueueFacts
            items={[
              {
                label: t("monitor.col.seen"),
                value: format.relative(unixSeconds(finding.lastSeen), now),
                mono: true,
              },
              {
                label: t("monitor.col.severity"),
                value:
                  finding.severity === "warning"
                    ? t("monitor.severity.warning")
                    : finding.severity === "info"
                      ? t("monitor.severity.info")
                      : finding.severity,
              },
              {
                label: t("monitor.col.declared"),
                value: finding.declared ? (
                  <Badge tone="neutral">{t("monitor.declared")}</Badge>
                ) : (
                  <span className="text-fg-tertiary">—</span>
                ),
              },
              {
                label: t("identity.col.state"),
                value: finding.resolvedAt
                  ? format.dateTime(unixSeconds(finding.resolvedAt), { seconds: true })
                  : t("monitor.state.openOne"),
                mono: Boolean(finding.resolvedAt),
              },
            ]}
          />

          <QueueSection
            title={t("monitor.col.subject")}
            icon={finding.severity === "warning" ? <ShieldAlert aria-hidden /> : <ShieldCheck aria-hidden />}
            borderTop={false}
          >
            <p className="text-sm leading-relaxed text-fg-secondary">
              {finding.detail || t("monitor.openOnlyHint")}
            </p>
          </QueueSection>

          <QueueSection title={t("monitor.col.seen")} icon={<FileText aria-hidden />}>
            <QueueFieldList
              items={[
                { label: t("monitor.col.kind"), value: kindLabel(finding.kind) },
                {
                  label: t("monitor.firstSeen", { at: "" }).replace(/s+$/, ""),
                  value: format.dateTime(unixSeconds(finding.firstSeen), { seconds: true }),
                  mono: true,
                },
                {
                  label: t("monitor.col.lastSeen"),
                  value: format.dateTime(unixSeconds(finding.lastSeen), { seconds: true }),
                  mono: true,
                },
              ]}
            />
          </QueueSection>
        </>
      ) : null}
    </QueueDrawer>
  );
}

/** 目录归属条目详情浮层抽屉 */
export function ItemDetailDrawer({
  item,
  onClose,
  stepper,
}: {
  item: MonitorItem | null;
  onClose: () => void;
  stepper: QueueStepperProps;
}) {
  const { t, format } = useI18n();
  const hostId = useCurrentHostId();
  const rule = useRuleLabel();

  return (
    <QueueDrawer
      open={item !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={item ? tKey(t, "monitor.category.", item.category as ItemCategory) : t("monitor.view.items")}
      eyebrow={item ? [item.root, item.group].filter(Boolean).join(" / ") : undefined}
      badge={
        item ? (
          <>
            <Badge tone={CATEGORY_TONE[item.category] ?? "neutral"} dot>
              {rule(item.rule)}
            </Badge>
            {item.severity === "warning" ? <Badge tone="warning">{t("monitor.severity.warning")}</Badge> : null}
            {item.truncated ? <Badge tone="neutral">{t("monitor.truncated")}</Badge> : null}
          </>
        ) : null
      }
      stepper={stepper}
      extraHint={
        <span className="inline-flex items-center gap-1">
          <Kbd>C</Kbd>
          <span>{t("common.copy")}</span>
        </span>
      }
    >
      {item ? (
        <>
          <div className="flex items-start justify-between gap-2 rounded-lg bg-inset/70 px-3.5 py-2.5">
            <span className="min-w-0 break-all font-mono text-xs leading-5 text-fg">{item.path}</span>
            <CopyInlineButton value={item.path} withLabel />
          </div>

          <QueueFacts
            items={[
              { label: t("monitor.col.owner"), value: `${item.uid}:${item.gid}`, mono: true },
              { label: t("monitor.col.mode"), value: modeText(item.mode, item.isDir), mono: true },
              { label: t("monitor.col.rule"), value: rule(item.rule) },
              {
                label: t("monitor.col.lastSeen"),
                value: item.lastSeen ? format.dateTime(unixSeconds(item.lastSeen), { seconds: true }) : "—",
                mono: Boolean(item.lastSeen),
              },
            ]}
          />

          <QueueSection title={t("monitor.col.attribution")} icon={<FolderTree aria-hidden />} borderTop={false}>
            {item.services.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {item.services.map((s) => (
                  <AppLink
                    key={s}
                    to="/hosts/$hostId/services/$name"
                    params={{ hostId, name: s }}
                    className="inline-flex items-center rounded-md bg-inset px-2.5 py-1 font-mono text-xs text-fg transition-colors hover:bg-hover hover:text-accent-fg"
                  >
                    {s}
                  </AppLink>
                ))}
              </div>
            ) : item.object ? (
              <p className="font-mono text-xs text-state-info">{item.object}</p>
            ) : (
              <p className="text-sm text-fg-tertiary">
                {item.category === "unregistered" ? t("monitor.nobody") : "—"}
              </p>
            )}
          </QueueSection>
        </>
      ) : null}
    </QueueDrawer>
  );
}
