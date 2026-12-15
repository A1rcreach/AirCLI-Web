import { useI18n } from "../../i18n/i18n-context";
import { formatDateTime, formatRelative } from "../../i18n/format";
import { Badge } from "../../components/base/Badge";
import { Fields } from "../../components/composite/Fields";
import { Metric } from "../../components/composite/Metric";
import { ABI_BLOCKS_BIND, sandboxAbi } from "./model";
import { PhaseBadge } from "./labels";
import type { GatewayStatus } from "./source";

/** 网关进程状态卡：进程相位、代次、PID、重启、沙箱。网关是 CTL 服务的子进程，没有安装、重启、卸载这些操作。 */
export function GatewayStatusCard({ status, now }: { status: GatewayStatus | null; now: number }) {
  const { t, locale } = useI18n();
  const label = t("sites.status");
  if (!status) {
    return (
      <section aria-label={label} className="rounded-lg border border-dashed border-line-strong p-4">
        <p className="text-sm text-fg-secondary">{t("sites.notConfigured")}</p>
      </section>
    );
  }
  const abi = sandboxAbi(status.sandbox);
  const backoff = status.phase === "backoff";
  return (
    <section aria-label={label} className="material-glass flex flex-col gap-4 rounded-lg p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <h2 className="text-sm font-medium text-fg-secondary">{label}</h2>
          <PhaseBadge phase={status.phase} />
        </span>
        <span className="text-xs text-fg-tertiary">{status.startedAt ? t("sites.startedAt", { when: formatRelative(locale, status.startedAt, now) }) : ""}</span>
      </header>
      <div className="grid grid-cols-2 gap-4 compact:grid-cols-4">
        <Metric value={"#" + status.generation} label={t("sites.generation")} />
        <Metric value={status.pid || "—"} label="PID" />
        <Metric value={status.restarts} tone={status.restarts ? "text-state-warning" : undefined} label={t("sites.restarts")} />
        <Metric value={status.sites} label={t("sites.siteCount")} />
      </div>
      {backoff ? (
        <p role="status" className="rounded-md bg-state-warning-soft px-3 py-2 text-sm text-state-warning">
          {status.retryAt ? t("sites.backoffAt", { when: formatRelative(locale, status.retryAt, now) }) : t("sites.backoff")}
        </p>
      ) : null}
      <Fields
        items={[
          [
            t("sites.sandbox"),
            status.sandbox ? (
              <span key="s" className="flex flex-wrap items-center gap-2">
                <Badge tone="success" mono>
                  {abi === null ? status.sandbox : "Landlock ABI " + abi}
                </Badge>
                {abi !== null && abi < ABI_BLOCKS_BIND ? <span className="text-xs text-fg-tertiary">{t("sites.sandbox.oldAbi", { min: ABI_BLOCKS_BIND })}</span> : null}
              </span>
            ) : (
              <span key="s" className="flex flex-wrap items-center gap-2">
                <Badge tone="danger" dot>
                  {t("sites.sandbox.none")}
                </Badge>
                <span className="text-xs text-state-danger">{t("sites.sandbox.noneHint")}</span>
              </span>
            ),
          ],
          [t("sites.lastExit"), status.lastExit, { mono: true }],
          [t("sites.startedAtLabel"), status.startedAt ? formatDateTime(locale, status.startedAt, { seconds: true }) : "", { mono: true }],
          [t("sites.retryAtLabel"), backoff && status.retryAt ? formatDateTime(locale, status.retryAt, { seconds: true }) : "", { mono: true }],
        ]}
      />
    </section>
  );
}
