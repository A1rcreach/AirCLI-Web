import { useState } from "react";
import { clsx } from "clsx";
import { Activity, ChevronDown, ChevronUp, Download, X } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { useToast } from "../../components/base/toast-context";
import { usePerfPrefs } from "./prefs";
import { usePerfController, usePerfSnapshot } from "./perf-context";

function fpsTone(fps: number | null): "good" | "warn" | "bad" | "idle" {
  if (fps === null) return "idle";
  if (fps >= 50) return "good";
  if (fps >= 42) return "warn";
  return "bad";
}

function downloadJson(filename: string, json: string): void {
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * 轨 A 实时性能悬浮 HUD（纯观测者）：
 * - 默认关闭（hudEnabled === false）时返回 null，零采样订阅、零 DOM 与零渲染开销；
 * - 仅订阅只读 PerfSnapshot 并提供快照导出，绝不反向修改渲染策略或触发降档逻辑。
 */
export function PerfHud() {
  const { hudEnabled } = usePerfPrefs();
  if (!hudEnabled) return null;
  return <PerfHudPanel />;
}

function PerfHudPanel() {
  const { t } = useI18n();
  const toast = useToast();
  const controller = usePerfController();
  const snap = usePerfSnapshot();
  const [collapsed, setCollapsed] = useState(false);

  const tone = fpsTone(snap.fps.currentFps);
  const dotClass =
    tone === "good"
      ? "bg-state-success"
      : tone === "warn"
        ? "bg-state-warning"
        : tone === "bad"
          ? "bg-state-danger"
          : "bg-fg-tertiary";

  const onExport = () => {
    const json = controller.exportSnapshotJson();
    downloadJson(`aircli-perf-${Date.now()}.json`, json);
    toast({ tone: "success", title: t("perf.export.done") });
  };

  return (
    <aside
      aria-label={t("perf.hud.title")}
      data-perf-hud=""
      data-perf-observer="pure"
      data-surface="overlay"
      className={clsx(
        "fixed bottom-9 right-3 z-(--z-floating) select-none rounded-xl border border-line material-glass text-xs text-fg shadow-floating transition-[opacity,transform] duration-fast",
        collapsed ? "px-2.5 py-1.5" : "w-72 px-3 py-2.5",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-mono">
          <span aria-hidden className={clsx("size-2 shrink-0 rounded-full", dotClass)} />
          <Activity aria-hidden className="size-3.5 text-fg-tertiary" />
          <span className="font-semibold tabular-nums">
            {snap.fps.currentFps !== null ? `${snap.fps.currentFps} FPS` : "-- FPS"}
          </span>
          <span className="rounded-sm bg-elevated px-1.5 py-0.5 text-2xs font-medium text-fg-secondary">
            T{snap.material.materialTier}/T{snap.material.capabilityMaxTier}
            {snap.material.degraded ? " ↓" : ""}
          </span>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            aria-label={collapsed ? t("perf.hud.expand") : t("perf.hud.collapse")}
            onClick={() => setCollapsed((c) => !c)}
            className="inline-flex size-6 items-center justify-center rounded-md text-fg-tertiary transition-colors hover:bg-hover hover:text-fg"
          >
            {collapsed ? <ChevronUp aria-hidden className="size-3.5" /> : <ChevronDown aria-hidden className="size-3.5" />}
          </button>
          <button
            type="button"
            aria-label={t("perf.hud.close")}
            onClick={() => controller.setHudEnabled(false)}
            className="inline-flex size-6 items-center justify-center rounded-md text-fg-tertiary transition-colors hover:bg-hover hover:text-fg"
          >
            <X aria-hidden className="size-3.5" />
          </button>
        </div>
      </div>

      {!collapsed ? (
        <div className="mt-2 flex flex-col gap-2 border-t border-line-subtle pt-2">
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-2xs">
            <div className="flex items-center justify-between">
              <dt className="text-fg-tertiary">Drops</dt>
              <dd className="tabular-nums text-fg">{snap.fps.frameDrops}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-fg-tertiary">LongTask</dt>
              <dd className="tabular-nums text-fg">
                {snap.fps.longTaskCount}
                {snap.fps.maxLongTaskMs > 0 ? ` (${snap.fps.maxLongTaskMs}ms)` : ""}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-fg-tertiary">LCP</dt>
              <dd className="tabular-nums text-fg">
                {snap.webVitals.lcpMs !== null ? `${snap.webVitals.lcpMs}ms` : "--"}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-fg-tertiary">CLS</dt>
              <dd className="tabular-nums text-fg">
                {snap.webVitals.cls !== null ? snap.webVitals.cls.toFixed(3) : "--"}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-fg-tertiary">INP</dt>
              <dd className="tabular-nums text-fg">
                {snap.webVitals.inpMs !== null ? `${snap.webVitals.inpMs}ms` : "--"}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-fg-tertiary">Cache</dt>
              <dd className="tabular-nums text-fg">
                {snap.queries.cacheHitRate !== null ? `${snap.queries.cacheHitRate}%` : "--"}
              </dd>
            </div>
            <div className="col-span-2 flex items-center justify-between">
              <dt className="text-fg-tertiary">Req p50/p95/p99</dt>
              <dd className="tabular-nums text-fg">
                {snap.queries.p50DurationMs !== null ? `${snap.queries.p50DurationMs}` : "--"}/
                {snap.queries.p95DurationMs !== null ? `${snap.queries.p95DurationMs}` : "--"}/
                {snap.queries.p99DurationMs !== null ? `${snap.queries.p99DurationMs}ms` : "--"}
              </dd>
            </div>
          </dl>

          <div className="flex items-center justify-between gap-1.5 pt-0.5">
            <span className="truncate font-mono text-2xs text-fg-tertiary">
              {snap.material.renderStrategy} · {snap.material.theme}
            </span>
            <button
              type="button"
              onClick={onExport}
              className="inline-flex items-center gap-1 rounded-md border border-line-subtle bg-surface/80 px-2 py-1 text-2xs font-medium text-fg-secondary transition-colors hover:bg-hover hover:text-fg"
            >
              <Download aria-hidden className="size-3" />
              {t("perf.hud.export")}
            </button>
          </div>
        </div>
      ) : null}
    </aside>
  );
}
