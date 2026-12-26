import { useI18n } from "../../i18n/i18n-context";
import { Waypoints } from "lucide-react";
import { Badge } from "../../components/base/Badge";
import { EmptyState } from "../../components/composite/EmptyState";
import { ABI_BLOCKS_BIND, sandboxAbi } from "./model";
import { StatusIndicator, type StatusState } from "../../components/base/StatusIndicator";
import { PhaseBadge } from "./labels";
import type { GatewayStatus } from "./source";
import { unixSeconds } from "../../primitive/time";

/** 网关进程状态条：紧凑横向布局，集中展示相位、代次、PID、重启、沙箱与启动时间。 */
export function GatewayStatusCard({ status, now }: { status: GatewayStatus | null; now: number }) {
  const { t, format } = useI18n();
  const label = t("sites.status");
  if (!status) {
    return <EmptyState size="sm" label={label} icon={<Waypoints className="size-5" />} title={t("sites.notConfigured")} />;
  }
  const abi = sandboxAbi(status.sandbox);
  const backoff = status.phase === "backoff";
  return (
    <section
      aria-label={label}
      className="material-rim flex flex-col gap-2.5 rounded-(--card-radius) border border-transparent bg-(--card-bg) px-4 py-3 shadow-(--card-shadow)"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <StatusIndicator state={gatewayPhaseToStatus(status.phase)} size="card" />
          <h2 className="text-sm font-medium text-fg">{label}</h2>
          <PhaseBadge phase={status.phase} />
          {status.startedAt ? <span className="text-xs text-fg-tertiary">{t("sites.startedAt", { when: format.relative(unixSeconds(status.startedAt), unixSeconds(now)) })}</span> : null}
        </div>
        <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-xs">
          <div className="flex items-baseline gap-1.5">
            <dt className="text-fg-tertiary">{t("sites.generation")}</dt>
            <dd className="font-semibold text-fg">#{status.generation}</dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt className="text-fg-tertiary">PID</dt>
            <dd className="font-semibold text-fg">{status.pid || "—"}</dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt className="text-fg-tertiary">{t("sites.restarts")}</dt>
            <dd className={status.restarts ? "font-semibold text-state-warning" : "font-semibold text-fg"}>{status.restarts}</dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt className="text-fg-tertiary">{t("sites.siteCount")}</dt>
            <dd className="font-semibold text-fg">{status.sites}</dd>
          </div>
        </dl>
      </div>

      {backoff ? (
        <p role="status" className="rounded-md bg-state-warning-soft px-3 py-1.5 text-xs text-state-warning">
          {status.retryAt ? t("sites.backoffAt", { when: format.relative(unixSeconds(status.retryAt), unixSeconds(now)) }) : t("sites.backoff")}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line-subtle pt-2 text-xs">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="text-fg-tertiary">{t("sites.sandbox")}:</span>
          {status.sandbox ? (
            <>
              <Badge tone="success" mono>
                {abi === null ? status.sandbox : "Landlock ABI " + abi}
              </Badge>
              {abi !== null && abi < ABI_BLOCKS_BIND ? <span className="text-fg-tertiary">{t("sites.sandbox.oldAbi", { min: ABI_BLOCKS_BIND })}</span> : null}
            </>
          ) : (
            <>
              <Badge tone="danger" dot>
                {t("sites.sandbox.none")}
              </Badge>
              <span className="text-state-danger">{t("sites.sandbox.noneHint")}</span>
            </>
          )}
        </span>
        {status.lastExit ? (
          <span className="text-fg-tertiary">
            {t("sites.lastExit")}: <span className="font-mono text-fg-secondary">{status.lastExit}</span>
          </span>
        ) : null}
        {status.startedAt ? (
          <span className="text-fg-tertiary">
            {t("sites.startedAtLabel")}: <span className="font-mono text-fg-secondary">{format.dateTime(unixSeconds(status.startedAt), { seconds: true })}</span>
          </span>
        ) : null}
        {backoff && status.retryAt ? (
          <span className="text-fg-tertiary">
            {t("sites.retryAtLabel")}: <span className="font-mono text-fg-secondary">{format.dateTime(unixSeconds(status.retryAt), { seconds: true })}</span>
          </span>
        ) : null}
      </div>
    </section>
  );
}

function gatewayPhaseToStatus(phase: GatewayStatus["phase"]): StatusState {
  if (phase === "running") return "online";
  if (phase === "backoff") return "warning";
  if (phase === "stopped") return "offline";
  return "critical";
}
