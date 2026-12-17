import type { ReactNode } from "react";
import { Activity, Cpu, HardDrive, History, Layers, MemoryStick, Network } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { ScrollRegion } from "../../layout/ScrollRegion";
import { Sparkline } from "../../components/composite/Sparkline";
import { ErrorCallout } from "../../components/composite/ErrorCallout";
import { ResourceView } from "../../components/composite/ResourceView";
import { useResource } from "../../primitive/async";
import { useBytes } from "./use-labels";
import { STATS_POLL_MS, STATS_WINDOW_MS, cpuPercent, ratePerSecond } from "./model";
import type { Sample } from "./source";
import { useServiceDetail } from "./service-detail-context";
import { useMonitorSource } from "../monitoring/monitor-source-context";

const CAPACITY = STATS_WINDOW_MS / STATS_POLL_MS;

/**
 * 资源标签页：默认只展示实时 service.stats（内存里最近 5 分钟）。
 * 服务开启 history 后，再拉 service.monitor.history 画历史曲线；未开启时不请求历史。
 * CPU 按相邻两次累计时间之差算（一个核 = 100%）；运行时不记的计数（-1）写“不记录”。
 */
export function MetricsView() {
  const { t, locale } = useI18n();
  const { detail, stats } = useServiceDetail();
  const bytes = useBytes();
  const samples = stats.samples;
  const last = samples[samples.length - 1];
  const prev = samples[samples.length - 2];
  const nf = (d: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: d });
  const series = (pick: (s: Sample) => number) => samples.map((s) => (pick(s.sample) < 0 ? null : pick(s.sample)));
  const rates = (pick: (s: Sample) => number) => samples.map((s, i) => ratePerSecond(samples[i - 1], s, pick));
  const cpu = samples.map((s, i) => cpuPercent(samples[i - 1], s));
  const lastCpu = last ? cpuPercent(prev, last) : null;
  const rate = (v: number | null) => (v === null ? null : bytes(v) + "/s");
  const kept = (pick: (s: Sample) => number) => !last || pick(last.sample) >= 0;

  if (!stats.support.ok) {
    return (
      <ScrollRegion label={t("services.tab.metrics")} restorationId="services.tab">
        <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-inset text-fg-tertiary">
            <Activity aria-hidden className="size-5" />
          </span>
          <p className="text-sm font-medium text-fg-secondary">{t("services.metrics.unsupported")}</p>
          <p className="max-w-md font-mono text-xs text-fg-tertiary">{stats.support.reason}</p>
        </div>
      </ScrollRegion>
    );
  }
  const mem = last?.sample;
  const memShare = mem && mem.memLimit > 0 && mem.memBytes >= 0 ? mem.memBytes / mem.memLimit : null;
  return (
    <ScrollRegion label={t("services.tab.metrics")} restorationId="services.tab">
      <div className="flex flex-col gap-3 p-4 narrow:gap-4 narrow:p-6">
        <div className="flex items-start justify-between gap-3 text-xs text-fg-tertiary">
          <span className="inline-flex min-w-0 items-start gap-2">
            <span className="mt-1.5 size-1.5 shrink-0 animate-node-pulse rounded-full bg-accent" aria-hidden />
            {t("services.metrics.live", { s: STATS_POLL_MS / 1000, m: STATS_WINDOW_MS / 60_000 })}
          </span>
          <span className="shrink-0 whitespace-nowrap rounded-full bg-inset px-2 py-0.5 font-mono text-2xs">{t("services.metrics.samples", { n: samples.length })}</span>
        </div>
        {stats.error ? <ErrorCallout error={stats.error} /> : null}
        <div className="grid grid-cols-1 gap-3 narrow:gap-4 compact:grid-cols-2">
          <MetricCard icon={<Cpu aria-hidden className="size-4" />} title={t("services.metric.cpu")} value={lastCpu === null ? "—" : nf(1).format(lastCpu) + "%"} hint={t("services.metric.cpuHint")}>
            <Sparkline label={t("services.metric.cpu")} values={cpu} capacity={CAPACITY} className="h-24 w-full" />
          </MetricCard>
          <MetricCard
            icon={<MemoryStick aria-hidden className="size-4" />}
            title={t("services.metric.mem")}
            value={mem && mem.memBytes >= 0 ? bytes(mem.memBytes) : kept((s) => s.memBytes) ? "—" : t("services.metric.notKept")}
            hint={mem ? (mem.memLimit > 0 ? t("services.metric.memLimit", { limit: bytes(mem.memLimit) }) : t("services.metric.noLimit")) : undefined}
            aside={memShare === null ? null : <Gauge share={memShare} label={t("services.metric.memShare")} />}
          >
            <Sparkline label={t("services.metric.mem")} values={series((s) => s.memBytes)} max={mem && mem.memLimit > 0 ? mem.memLimit : undefined} capacity={CAPACITY} color="var(--color-decor-warm)" className="h-24 w-full" />
          </MetricCard>
          <MetricCard icon={<Layers aria-hidden className="size-4" />} title={t("services.metric.pids")} value={mem ? (mem.pids >= 0 ? nf(0).format(mem.pids) : t("services.metric.notKept")) : "—"}>
            <Sparkline label={t("services.metric.pids")} values={series((s) => s.pids)} capacity={CAPACITY} color="var(--color-info)" className="h-16 w-full" />
          </MetricCard>
          <IoCard
            icon={<HardDrive aria-hidden className="size-4" />}
            title={t("services.metric.io")}
            a={{ label: t("services.metric.read"), value: kept((s) => s.ioRead) ? rate(last ? ratePerSecond(prev, last, (s) => s.ioRead) : null) : null, series: rates((s) => s.ioRead) }}
            b={{ label: t("services.metric.write"), value: kept((s) => s.ioWrite) ? rate(last ? ratePerSecond(prev, last, (s) => s.ioWrite) : null) : null, series: rates((s) => s.ioWrite) }}
            notKept={!kept((s) => s.ioRead) && !kept((s) => s.ioWrite)}
          />
          <IoCard
            icon={<Network aria-hidden className="size-4" />}
            title={t("services.metric.net")}
            a={{ label: t("services.metric.rx"), value: kept((s) => s.netRx) ? rate(last ? ratePerSecond(prev, last, (s) => s.netRx) : null) : null, series: rates((s) => s.netRx) }}
            b={{ label: t("services.metric.tx"), value: kept((s) => s.netTx) ? rate(last ? ratePerSecond(prev, last, (s) => s.netTx) : null) : null, series: rates((s) => s.netTx) }}
            notKept={!kept((s) => s.netRx) && !kept((s) => s.netTx)}
          />
        </div>
        <HistorySection name={detail.info.name} enabled={detail.monitor.history.enabled} />
      </div>
    </ScrollRegion>
  );
}

function HistorySection({ name, enabled }: { name: string; enabled: boolean }) {
  const { t, locale } = useI18n();
  const bytes = useBytes();
  const source = useMonitorSource();
  const history = useResource((signal) => (enabled ? source.history(name, { limit: 240 }, signal) : Promise.resolve([])), [source, name, enabled]);
  const nf = (d: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: d });
  if (!enabled) {
    return (
      <section aria-label={t("services.metrics.history")} className="flex items-center gap-3 rounded-(--card-radius) border border-(--card-border) bg-(--table-head-bg) px-4 py-3 text-sm text-fg-secondary">
        <History aria-hidden className="size-4 shrink-0 text-fg-tertiary" />
        {t("services.metrics.historyOff")}
      </section>
    );
  }
  return (
    <section aria-label={t("services.metrics.history")} className="flex flex-col gap-3">
      <header className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-fg">{t("services.metrics.history")}</h3>
        <span className="text-xs text-fg-tertiary">{t("services.metrics.historyHint")}</span>
      </header>
      <ResourceView resource={history}>
        {(points) =>
          points.length === 0 ? (
            <p className="text-sm text-fg-tertiary">{t("services.metrics.historyEmpty")}</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 narrow:gap-4 compact:grid-cols-2">
              <MetricCard icon={<Cpu aria-hidden className="size-4" />} title={t("services.metric.cpu")} value={nf(1).format(points[points.length - 1]?.cpu ?? 0) + "%"} hint={t("services.metrics.history")}>
                <Sparkline label={t("services.metric.cpu")} values={points.map((p) => p.cpu)} capacity={Math.max(points.length, 24)} className="h-24 w-full" />
              </MetricCard>
              <MetricCard icon={<MemoryStick aria-hidden className="size-4" />} title={t("services.metric.mem")} value={bytes(points[points.length - 1]?.memory ?? 0)} hint={t("services.metrics.history")}>
                <Sparkline label={t("services.metric.mem")} values={points.map((p) => p.memory)} capacity={Math.max(points.length, 24)} className="h-24 w-full" />
              </MetricCard>
            </div>
          )
        }
      </ResourceView>
    </section>
  );
}

function MetricCard({ icon, title, value, hint, aside, children }: { icon: ReactNode; title: string; value: ReactNode; hint?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="material-glass flex flex-col gap-3 rounded-lg p-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-medium text-fg-secondary">
            <span className="text-accent-fg">{icon}</span>
            {title}
          </p>
          <p className="type-metric mt-2 text-3xl text-fg">{value}</p>
          {hint ? <p className="mt-0.5 text-xs text-fg-tertiary">{hint}</p> : null}
        </div>
        {aside}
      </header>
      {children}
    </section>
  );
}

function IoCard({ icon, title, a, b, notKept }: { icon: ReactNode; title: string; a: Pair; b: Pair; notKept: boolean }) {
  const { t } = useI18n();
  return (
    <section aria-label={title} className="material-glass flex flex-col gap-3 rounded-lg p-4">
      <p className="flex items-center gap-2 text-sm font-medium text-fg-secondary">
        <span className="text-accent-fg">{icon}</span>
        {title}
      </p>
      {notKept ? (
        <p className="py-4 text-sm text-fg-tertiary">{t("services.metric.notKeptHint")}</p>
      ) : (
        <div className="grid grid-cols-2 gap-4">
          {[a, b].map((p, i) => (
            <div key={p.label} className="flex flex-col gap-1">
              <span className="type-overline">{p.label}</span>
              <span className="font-mono text-lg text-fg">{p.value ?? "—"}</span>
              <Sparkline label={title + " " + p.label} values={p.series} capacity={CAPACITY} color={i ? "var(--color-decor-warm)" : "var(--color-accent-solid)"} className="h-12 w-full" />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

interface Pair {
  label: string;
  value: string | null;
  series: readonly (number | null)[];
}

/** 占上限的比例：环形进度，超过 85% 变警告色 */
function Gauge({ share, label }: { share: number; label: string }) {
  const R = 18;
  const C = 2 * Math.PI * R;
  const v = Math.min(1, Math.max(0, share));
  const color = v > 0.85 ? "var(--color-warning)" : "var(--color-decor-warm)";
  return (
    <div className="relative size-14 shrink-0" role="img" aria-label={label + " " + Math.round(v * 100) + "%"}>
      <svg viewBox="0 0 44 44" className="size-full -rotate-90 overflow-visible" aria-hidden>
        <circle cx="22" cy="22" r={R} fill="none" stroke="var(--color-border-subtle)" strokeWidth="4" />
        <circle cx="22" cy="22" r={R} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${v * C} ${C}`} style={{ filter: `drop-shadow(0 0 4px ${color})` }} />
      </svg>
      <span className="absolute inset-0 grid place-items-center font-mono text-2xs text-fg-secondary">{Math.round(v * 100)}%</span>
    </div>
  );
}

