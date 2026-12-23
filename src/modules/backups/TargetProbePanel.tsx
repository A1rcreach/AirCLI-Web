import { Badge } from "../../components/base/Badge";
import { useI18n } from "../../i18n/i18n-context";
import type { BackupTargetProbe } from "./model";

/** 最近一次存储目标能力探测结果面板 */
export function TargetProbePanel({ probe }: { probe: { name: string; result: BackupTargetProbe } }) {
  const { t } = useI18n();
  return (
        <section className="rounded-lg border border-line-subtle bg-raised/70 px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-fg">
              {t("backups.targets.probePanelTitle")} · {probe.name}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={probe.result.reachable ? "success" : "danger"} dot>
                {t("backups.targets.probeReachable")}: {probe.result.reachable ? t("backups.targets.yes") : t("backups.targets.no")}
              </Badge>
              <Badge tone="neutral">
                {t("backups.targets.probeCondCreate")}: {probe.result.conditional_create_supported ? t("backups.targets.yes") : t("backups.targets.no")}
              </Badge>
              <Badge tone="neutral">
                {t("backups.targets.probeObjLock")}: {probe.result.object_lock_supported ? t("backups.targets.yes") : t("backups.targets.no")}
              </Badge>
              <Badge tone="neutral">
                {t("backups.targets.probeFsync")}: {probe.result.fsync_supported ? t("backups.targets.yes") : t("backups.targets.no")}
              </Badge>
            </div>
          </div>
          {probe.result.detail ? <p className="mt-1.5 font-mono text-2xs text-fg-tertiary">{probe.result.detail}</p> : null}
        </section>
  );
}
