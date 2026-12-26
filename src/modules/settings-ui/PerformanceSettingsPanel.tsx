import { clsx } from "clsx";
import { Activity, Copy, Download, Gauge, Layers, MemoryStick, Network, RotateCcw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Switch } from "../../components/base/Switch";
import { Button } from "../../components/base/Button";
import { Badge } from "../../components/base/Badge";
import { useToast } from "../../components/base/toast-context";
import type { MaterialTier } from "../../theme/types";
import {
  usePerfController,
  usePerfPrefs,
  usePerfSnapshot,
  useRetainPerfSampling,
} from "../../primitive/perf";

const TIER_OPTIONS: readonly { value: MaterialTier | null; labelKey: "settings.perf.tierAuto" | "settings.perf.tier2" | "settings.perf.tier1" | "settings.perf.tier0" }[] = [
  { value: null, labelKey: "settings.perf.tierAuto" },
  { value: 2, labelKey: "settings.perf.tier2" },
  { value: 1, labelKey: "settings.perf.tier1" },
  { value: 0, labelKey: "settings.perf.tier0" },
];

function formatBytesMiB(bytes: number | null): string {
  if (bytes === null) return "--";
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

function downloadSnapshotJson(json: string): void {
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `aircli-perf-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * 设置页「性能与诊断」本机分区：
 * 所有开关与材质封顶只写入 localStorage（aircli.perf.prefs.v1），绝不向后端发送未注册 setting key。
 */
export function PerformanceSettingsPanel() {
  const { t } = useI18n();
  const toast = useToast();
  const prefs = usePerfPrefs();
  const controller = usePerfController();
  const snap = usePerfSnapshot();

  // 打开诊断页期间临时开启实时帧率采样，离开后自动释放
  useRetainPerfSampling(true);

  const onExport = () => {
    downloadSnapshotJson(controller.exportSnapshotJson());
    toast({ tone: "success", title: t("perf.export.done") });
  };

  const onCopy = async () => {
    const json = controller.exportSnapshotJson();
    try {
      await navigator.clipboard?.writeText(json);
      toast({ tone: "success", title: t("perf.export.copied") });
    } catch {
      downloadSnapshotJson(json);
      toast({ tone: "success", title: t("perf.export.done") });
    }
  };

  const fpsColor =
    snap.fps.currentFps === null
      ? "text-fg-tertiary"
      : snap.fps.currentFps >= 50
        ? "text-state-success"
        : snap.fps.currentFps >= 42
          ? "text-state-warning"
          : "text-state-danger";

  return (
    <div className="flex flex-col gap-6" data-local-pref="performance">
      <p className="text-sm text-fg-tertiary">{t("settings.perf.desc")}</p>

      {/* 本机控制开关与材质封顶 */}
      <section aria-labelledby="perf-controls-heading" className="flex flex-col gap-2">
        <p id="perf-controls-heading" className="type-label text-fg-secondary">
          {t("settings.perf.controls")}
        </p>
        <div className="hairline-top flex flex-col divide-y divide-line-subtle overflow-hidden rounded-xl border border-line-subtle bg-surface/90 shadow-highlight">
          <div className="px-5 py-4">
            <Switch
              label={t("settings.perf.hudTitle")}
              description={t("settings.perf.hudHelp")}
              checked={prefs.hudEnabled}
              onCheckedChange={controller.setHudEnabled}
            />
          </div>
          <div className="px-5 py-4">
            <Switch
              label={t("settings.perf.autoDowngradeTitle")}
              description={t("settings.perf.autoDowngradeHelp")}
              checked={prefs.autoDowngrade}
              onCheckedChange={controller.setAutoDowngrade}
            />
          </div>
          <div className="flex flex-col gap-3 px-5 py-4 narrow:flex-row narrow:items-center narrow:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-medium text-fg">{t("settings.perf.tierCapTitle")}</p>
              <p className="mt-0.5 text-xs text-fg-tertiary">{t("settings.perf.tierCapHelp")}</p>
            </div>
            <div role="radiogroup" aria-label={t("settings.perf.tierCapTitle")} className="inline-flex shrink-0 items-center rounded-lg border border-line-subtle bg-inset p-0.5">
              {TIER_OPTIONS.map((opt) => {
                const active = prefs.manualTierOverride === opt.value;
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => controller.setManualTierOverride(opt.value)}
                    className={clsx(
                      "rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-fast",
                      active ? "bg-selected text-fg shadow-highlight" : "text-fg-tertiary hover:text-fg",
                    )}
                  >
                    {t(opt.labelKey)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-xs text-fg-tertiary">{t("settings.local.note")}</span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              icon={<RotateCcw aria-hidden className="size-3.5" />}
              onClick={controller.restoreAutoTier}
              disabled={!snap.material.degraded && prefs.manualTierOverride === null}
            >
              {t("perf.action.restoreAuto")}
            </Button>
            <Button size="sm" variant="secondary" icon={<Copy aria-hidden className="size-3.5" />} onClick={() => void onCopy()}>
              {t("perf.action.copyJson")}
            </Button>
            <Button size="sm" variant="primary" icon={<Download aria-hidden className="size-3.5" />} onClick={onExport}>
              {t("perf.action.exportJson")}
            </Button>
          </div>
        </div>
      </section>

      {/* 实时诊断摘要网格 */}
      <section aria-labelledby="perf-metrics-heading" className="flex flex-col gap-2">
        <p id="perf-metrics-heading" className="type-label text-fg-secondary">
          {t("settings.perf.diagnostics")}
        </p>
        <div className="grid grid-cols-1 gap-3 narrow:grid-cols-2">
          {/* 帧率与主线程阻塞 */}
          <div data-surface="panel" className="flex flex-col gap-2 rounded-xl border border-line-subtle bg-surface/90 p-4 shadow-highlight">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-secondary">
                <Activity aria-hidden className="size-3.5 text-accent-fg" />
                {t("settings.perf.card.fps")}
              </span>
              <span className={clsx("font-mono text-base font-semibold tabular-nums", fpsColor)}>
                {snap.fps.currentFps !== null ? `${snap.fps.currentFps} FPS` : "--"}
              </span>
            </div>
            <dl className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <dt className="text-fg-tertiary">{t("settings.perf.frameDrops")}</dt>
                <dd className="font-mono text-fg tabular-nums">{snap.fps.frameDrops}</dd>
              </div>
              <div>
                <dt className="text-fg-tertiary">{t("settings.perf.longTasks")}</dt>
                <dd className="font-mono text-fg tabular-nums">
                  {snap.fps.longTaskCount}
                  {snap.fps.maxLongTaskMs > 0 ? ` · ${snap.fps.maxLongTaskMs}ms` : ""}
                </dd>
              </div>
              <div>
                <dt className="text-fg-tertiary">{t("settings.perf.droppedWindows")}</dt>
                <dd className="font-mono text-fg tabular-nums">{snap.fps.droppedWindows}</dd>
              </div>
            </dl>
          </div>

          {/* 材质管线与自适应守卫 */}
          <div data-surface="panel" className="flex flex-col gap-2 rounded-xl border border-line-subtle bg-surface/90 p-4 shadow-highlight">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-secondary">
                <Layers aria-hidden className="size-3.5 text-accent-fg" />
                {t("settings.perf.card.material")}
              </span>
              <Badge tone={snap.material.degraded ? "warning" : "info"}>
                Tier {snap.material.materialTier} / Cap T{snap.material.capabilityMaxTier}
              </Badge>
            </div>
            <dl className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <dt className="text-fg-tertiary">{t("settings.perf.renderStrategy")}</dt>
                <dd className="font-mono text-fg">{snap.material.renderStrategy}</dd>
              </div>
              <div>
                <dt className="text-fg-tertiary">{t("settings.perf.themeMode")}</dt>
                <dd className="font-mono text-fg">{snap.material.theme} / {snap.material.surfaceMode}</dd>
              </div>
              <div>
                <dt className="text-fg-tertiary">{t("settings.perf.capabilityCap")}</dt>
                <dd className="font-mono text-fg">Tier {snap.material.capabilityMaxTier}</dd>
              </div>
              <div>
                <dt className="text-fg-tertiary">{t("settings.perf.guardStatus")}</dt>
                <dd className="text-fg">
                  {snap.material.degraded
                    ? t("settings.perf.statusDegraded")
                    : prefs.manualTierOverride !== null
                      ? t("settings.perf.statusManual")
                      : t("settings.perf.statusNormal")}
                </dd>
              </div>
            </dl>
          </div>

          {/* Web Vitals */}
          <div data-surface="panel" className="flex flex-col gap-2 rounded-xl border border-line-subtle bg-surface/90 p-4 shadow-highlight">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-secondary">
                <Gauge aria-hidden className="size-3.5 text-accent-fg" />
                Web Vitals
              </span>
              <span className="font-mono text-2xs text-fg-tertiary">LCP / CLS / INP</span>
            </div>
            <dl className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <dt className="text-fg-tertiary">LCP</dt>
                <dd className="font-mono text-fg tabular-nums">
                  {snap.webVitals.lcpMs !== null ? `${snap.webVitals.lcpMs} ms` : "--"}
                </dd>
              </div>
              <div>
                <dt className="text-fg-tertiary">CLS</dt>
                <dd className="font-mono text-fg tabular-nums">
                  {snap.webVitals.cls !== null ? snap.webVitals.cls.toFixed(3) : "--"}
                </dd>
              </div>
              <div>
                <dt className="text-fg-tertiary">INP</dt>
                <dd className="font-mono text-fg tabular-nums">
                  {snap.webVitals.inpMs !== null ? `${snap.webVitals.inpMs} ms` : "--"}
                </dd>
              </div>
            </dl>
          </div>

          {/* 请求可观测性与内存 */}
          <div data-surface="panel" className="flex flex-col gap-2 rounded-xl border border-line-subtle bg-surface/90 p-4 shadow-highlight">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-secondary">
                <Network aria-hidden className="size-3.5 text-accent-fg" />
                {t("settings.perf.card.queries")}
              </span>
              <span className="font-mono text-2xs text-fg-tertiary tabular-nums">
                {snap.queries.successCount}/{snap.queries.totalRequests}
                {snap.queries.errorCount > 0 ? ` (${snap.queries.errorCount} err)` : ""}
              </span>
            </div>
            <dl className="grid grid-cols-3 gap-2 text-xs">
              <div className="col-span-2">
                <dt className="text-fg-tertiary">{t("settings.perf.latency")} (p50 / p95 / p99)</dt>
                <dd className="font-mono text-fg tabular-nums">
                  {snap.queries.p50DurationMs !== null ? `${snap.queries.p50DurationMs}` : "--"} /{" "}
                  {snap.queries.p95DurationMs !== null ? `${snap.queries.p95DurationMs}` : "--"} /{" "}
                  {snap.queries.p99DurationMs !== null ? `${snap.queries.p99DurationMs} ms` : "--"}
                </dd>
              </div>
              <div>
                <dt className="text-fg-tertiary">{t("settings.perf.cacheHitRate")}</dt>
                <dd className="font-mono text-fg tabular-nums">
                  {snap.queries.cacheHitRate !== null ? `${snap.queries.cacheHitRate}%` : "--"}
                </dd>
              </div>
              <div className="col-span-3">
                <dt className="inline-flex items-center gap-1 text-fg-tertiary">
                  <MemoryStick aria-hidden className="size-3" />
                  {t("settings.perf.memory")}
                </dt>
                <dd className="font-mono text-fg tabular-nums">
                  {snap.memory.supported
                    ? `${formatBytesMiB(snap.memory.usedJSHeapSize)} / ${formatBytesMiB(snap.memory.jsHeapSizeLimit)}`
                    : t("settings.perf.memoryUnavailable")}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>
    </div>
  );
}
