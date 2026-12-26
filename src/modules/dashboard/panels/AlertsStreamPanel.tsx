import { useMemo } from "react";
import { AlertTriangle, Bell, ScrollText } from "lucide-react";
import { clsx } from "clsx";
import { useI18n } from "../../../i18n/i18n-context";
import { AppLink } from "../../../navigation";
import { LOCAL_HOST_ID } from "../../../primitive/local-host";
import { useInbox } from "../../notifications/public";
import { pairRequests, requestResult } from "../../audit/public";
import { ResultBadge } from "../../audit/public";


import { PanelFrame } from "./panel-frame";
import { unixSeconds } from "../../../primitive/time";

export function AlertsStreamPanel({
  className,
  findings,
  findingsAllowed,
  auditItems,
  auditAllowed,
  nowSec,
}: {
  className?: string;
  findings: readonly { id: string | number; severity: string; subject: string; detail: string }[] | undefined;
  findingsAllowed: boolean;
  auditItems: readonly import("../../audit/public").DecisionRecord[] | undefined;
  auditAllowed: boolean;
  nowSec: number;
}) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const { state: inbox } = useInbox();

  const recentPairs = useMemo(() => (auditItems ? pairRequests(auditItems).slice(0, 4) : []), [auditItems]);

  return (
    <PanelFrame
      id="alerts"
      title={t("dashboard.panel.alerts")}
      icon={<Bell aria-hidden className="size-4" />}
      link={{ to: "/notifications" }}
      className={className}
    >
      <div className="flex flex-1 flex-col gap-3">
        {/* 告警发现 */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-2xs font-medium text-fg-tertiary">
            <span className="inline-flex items-center gap-1">
              <AlertTriangle aria-hidden className="size-3" />
              {t("dashboard.alerts.findings")}
            </span>
            <AppLink to="/hosts/$hostId/alerts" params={{ hostId: LOCAL_HOST_ID }} className="hover:text-accent-fg">
              {t("nav.host.alerts")}
            </AppLink>
          </div>
          {!findingsAllowed ? (
            <p className="text-xs text-fg-tertiary">{t("dashboard.permission.partial")}</p>
          ) : (findings?.length ?? 0) > 0 ? (
            <ul className="-mx-1.5 flex flex-col divide-y divide-line-subtle">
              {(findings ?? []).slice(0, 3).map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-2 px-1.5 py-1.5 text-xs" title={f.detail}>
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden
                      className={clsx(
                        "size-1.5 shrink-0 rounded-full",
                        f.severity === "warning" ? "bg-state-warning" : "bg-state-info",
                      )}
                    />
                    <span className="truncate font-mono text-fg">{f.subject}</span>
                  </span>
                  <span className="shrink-0 text-2xs text-fg-tertiary">{f.severity}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-fg-tertiary">{t("overview.monitor.clean")}</p>
          )}
        </div>

        {/* 站内未读通知 */}
        <div className="flex flex-col gap-1.5 border-t border-line-subtle pt-2.5">
          <div className="flex items-center justify-between text-2xs font-medium text-fg-tertiary">
            <span className="inline-flex items-center gap-1">
              <Bell aria-hidden className="size-3" />
              {t("overview.inbox.unread")} ({inbox.unread})
            </span>
            <AppLink to="/notifications" className="hover:text-accent-fg">
              {t("module.notifications")}
            </AppLink>
          </div>
          {inbox.items.length > 0 ? (
            <ul className="-mx-1.5 flex flex-col divide-y divide-line-subtle">
              {inbox.items.slice(0, 3).map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2 px-1.5 py-1 text-xs">
                  <span className={clsx("truncate", item.read ? "text-fg-secondary" : "font-medium text-fg")}>
                    {i18n.text(item.title)}
                  </span>
                  <span className="shrink-0 font-mono text-2xs text-fg-tertiary">
                    {format.relative(unixSeconds(item.lastAt), unixSeconds(nowSec))}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-fg-tertiary">{t("overview.inbox.none")}</p>
          )}
        </div>

        {/* 最近审计事件 */}
        {auditAllowed ? (
          <div className="flex flex-col gap-1.5 border-t border-line-subtle pt-2.5">
            <div className="flex items-center justify-between text-2xs font-medium text-fg-tertiary">
              <span className="inline-flex items-center gap-1">
                <ScrollText aria-hidden className="size-3" />
                {t("overview.recentAudit")}
              </span>
              <AppLink to="/governance/audit" className="hover:text-accent-fg">
                {t("module.audit")}
              </AppLink>
            </div>
            {recentPairs.length > 0 ? (
              <ul className="-mx-1.5 flex flex-col divide-y divide-line-subtle">
                {recentPairs.map((pair) => {
                  const head = pair.intent ?? pair.result;
                  if (!head) return null;
                  const res = requestResult(pair);
                  return (
                    <li key={head.requestId} className="flex items-center justify-between gap-2 px-1.5 py-1 text-xs">
                      <span className="truncate font-mono text-fg-secondary">
                        {head.account} · {head.op}
                      </span>
                      <ResultBadge result={res} />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-xs text-fg-tertiary">{t("overview.audit.empty")}</p>
            )}
          </div>
        ) : null}
      </div>
    </PanelFrame>
  );
}
