import * as m from "motion/react-m";
import { HardDrive, RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { tKey } from "../../i18n/locale";
import { HairlineMeter, KpiTile } from "../../components/visual";
import { SPRING_SNAPPY } from "../../runtime/motion";
import { Button } from "../../components/base/Button";
import { Skeleton } from "../../components/base/Skeleton";
import { HostCapabilityNotice } from "../../components/composite/HostCapabilityNotice";
import { ResourceView } from "../../domain-ui/composite/ResourceView";
import { StorageDonutChart } from "../../components/charts";
import { useHostQuery, queryKeys } from "../../api";
import { useSources } from "../../ports";
import { useTargetHostCapability } from "../../ports";
import { useBytes } from "../../domain-ui/runtime-ext";
import { BREAKPOINTS } from "../../primitive/viewport";
import { useViewportWidth } from "../../runtime/viewport";
import { reclaimRatio } from "./model";
import type { DiskUsage } from "./source";

export function RuntimeDiskSection() {
  const { t } = useI18n();
  const narrow = useViewportWidth() < BREAKPOINTS.narrow;
  const { runtimes: source } = useSources();
  const hostCap = useTargetHostCapability("docker");
  const disk = useHostQuery((n) => queryKeys.host.runtimes.disk(n), (signal) => source.disk(signal), { enabled: !hostCap.blocked });
  return (
    <section aria-label={t("panel.docker.disk")} className="flex flex-col gap-3">
      <header className="flex items-center justify-between gap-3">
        <h2 className="type-overline flex items-center gap-2">
          <HardDrive aria-hidden className="size-3.5" />
          {t("panel.docker.disk")}
        </h2>
        <Button size="sm" variant="ghost" icon={<RefreshCw aria-hidden className="size-3.5" />} unavailableReason={hostCap.reason} onClick={disk.reload}>
          {t("common.refresh")}
        </Button>
      </header>
      {hostCap.blocked ? <HostCapabilityNotice message={hostCap.reason} tone="blocked" /> : <ResourceView resource={disk} skeleton={<Skeleton className="h-28 w-full" />}>
        {(d) =>
          narrow ? (
            <DiskStack disk={d} />
          ) : (
            <div className="grid grid-cols-1 gap-4 inspector:grid-cols-[minmax(0,1fr)_280px]">
              <DiskTiles disk={d} />
              <div className="rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) p-3 shadow-(--card-shadow)">
                <StorageDonutChart
                  height={210}
                  slices={[
                    { name: t("panel.docker.disk.images"), value: d.images.size },
                    { name: t("panel.docker.disk.containers"), value: d.containers.size },
                    { name: t("panel.docker.disk.volumes"), value: d.volumes.size },
                    { name: t("panel.docker.disk.build_cache"), value: d.build_cache.size },
                  ]}
                />
              </div>
            </div>
          )
        }
      </ResourceView>}
    </section>
  );
}

function DiskTiles({ disk }: { disk: DiskUsage }) {
  const { t } = useI18n();
  const bytes = useBytes();
  const rows = [
    ["images", disk.images],
    ["containers", disk.containers],
    ["volumes", disk.volumes],
    ["build_cache", disk.build_cache],
  ] as const;
  return (
    <m.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING_SNAPPY}
      className="grid grid-cols-2 gap-3 compact:grid-cols-4"
    >
      {rows.map(([key, u]) => {
        const ratio = reclaimRatio(u);
        const pct = Math.round(ratio * 100);
        return (
          <KpiTile
            key={key}
            label={tKey(t, "panel.docker.disk.", key)}
            value={bytes(u.size)}
            subtext={t("runtimes.disk.count", { n: u.count, active: u.active })}
            icon={key === "containers" ? "runtimes" : "disk"}
            iconTinted
            density="comfortable"
            meter={{ value: pct, tone: pct >= 70 ? "warning" : "disk" }}
          />
        );
      })}
    </m.div>
  );
}

/** 四类占用各自的色（只作数据标记）：镜像、容器、卷、构建缓存 */
const DISK_HUE = {
  images: "var(--color-accent-solid)",
  containers: "var(--color-decor-warm)",
  volumes: "var(--color-info)",
  build_cache: "var(--color-warning)",
} as const;

/**
 * 手机上的磁盘占用：一个总数 + 一条按类别分段的堆叠条，下面每类一行（色点、名字、个数，右侧大小与可回收）。
 * 不再是四块挤在两列里、数字被折成两行的大方块。
 */
function DiskStack({ disk }: { disk: DiskUsage }) {
  const { t } = useI18n();
  const bytes = useBytes();
  const rows = [
    ["images", disk.images],
    ["containers", disk.containers],
    ["volumes", disk.volumes],
    ["build_cache", disk.build_cache],
  ] as const;
  const total = rows.reduce((n, [, u]) => n + u.size, 0);
  const reclaim = rows.reduce((n, [, u]) => n + u.reclaimable, 0);
  return (
    <div data-surface="panel" data-panel-tone="glass" className="flex flex-col gap-3 rounded-lg p-4">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="type-overline">{t("runtimes.disk.total")}</p>
          <p className="type-metric whitespace-nowrap text-fg">{bytes(total)}</p>
        </div>
        <p className="shrink-0 pb-1 text-xs text-fg-tertiary">{t("runtimes.disk.reclaim", { size: bytes(reclaim) })}</p>
      </div>
      <HairlineMeter value={total > 0 ? (reclaim / total) * 100 : 0} tone="disk" size="xs" label={t("runtimes.disk.reclaimable")} />
      <div aria-hidden className="flex h-[3px] gap-0.5 overflow-hidden rounded-full bg-line-subtle/80">
        {rows.map(([key, u]) => (total > 0 && u.size > 0 ? <span key={key} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: (u.size / total) * 100 + "%", background: DISK_HUE[key] }} /> : null))}
      </div>
      <ul className="-mx-1 flex flex-col divide-y divide-line-subtle">
        {rows.map(([key, u]) => (
          <li key={key} className="flex items-center gap-3 px-1 py-2.5">
            <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: DISK_HUE[key] }} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm text-fg">{tKey(t, "panel.docker.disk.", key)}</span>
              <span className="truncate text-2xs text-fg-tertiary">{t("runtimes.disk.count", { n: u.count, active: u.active })}</span>
            </span>
            <span className="flex shrink-0 flex-col items-end">
              <span className="font-mono text-sm tabular-nums text-fg">{bytes(u.size)}</span>
              <span className="text-2xs text-fg-tertiary">{t("runtimes.disk.reclaim", { size: bytes(u.reclaimable) })}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 一组运行时扩展写（镜像、网络、卷）：主操作（拉取/新建）直接露出，删除与清理收进右上角 ⋯ 危险菜单；高危项仍仅对管理员出现 */
