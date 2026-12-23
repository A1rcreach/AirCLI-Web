import type { ReactNode } from "react";
import type { NodeTelemetryCapabilities } from "../../contract/contract";
import { useI18n } from "../../i18n/i18n-context";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { Badge } from "../../components/base/Badge";
import { fmtBytes } from "./node-telemetry-format";

export interface NodeCapabilitiesPanelProps {
  readonly capabilities: NodeTelemetryCapabilities | undefined;
}

type CapStatus = "ready" | "degraded" | "unprivileged" | "unsupported";

const STATUS_LABEL_KEY = {
  ready: "nodes.cap.status.ready",
  degraded: "nodes.cap.status.degraded",
  unprivileged: "nodes.cap.status.unprivileged",
  unsupported: "nodes.cap.status.unsupported",
} as const;

function normStatus(s: string | undefined): CapStatus {
  if (s === "ready" || s === "degraded" || s === "unprivileged" || s === "unsupported") return s;
  return "unsupported";
}

function statusTone(s: CapStatus): "success" | "warning" | "neutral" {
  if (s === "ready") return "success";
  if (s === "degraded") return "warning";
  return "neutral";
}

interface CapItem {
  readonly key: string;
  readonly title: string;
  readonly status: CapStatus;
  readonly note?: string;
  readonly body: ReactNode;
}

/**
 * Sentinel P2 能力驱动硬件与运行时区：
 * - unsupported：整块隐藏，绝不渲染空框或 0；
 * - unprivileged：简洁诚实地展示所需权限说明；
 * - ready / degraded：清晰呈现对应指标与状态。
 */
export function NodeCapabilitiesPanel({ capabilities }: NodeCapabilitiesPanelProps) {
  const { t } = useI18n();
  if (!capabilities) return null;

  const items: CapItem[] = [];

  if (capabilities.systemd) {
    const cap = capabilities.systemd;
    const status = normStatus(cap.status);
    if (status !== "unsupported") {
      items.push({
        key: "systemd",
        title: "systemd",
        status,
        note: cap.note,
        body:
          status === "unprivileged" ? null : (
            <div className="flex flex-col gap-1 font-mono text-xs tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-fg-tertiary">{t("nodes.cap.failedUnits")}</span>
                <span className={cap.failed_count > 0 ? "font-semibold text-state-warning" : "text-fg"}>
                  {cap.failed_count}
                </span>
              </div>
              {cap.failed_units && cap.failed_units.length > 0 ? (
                <div className="truncate text-2xs text-state-warning" title={cap.failed_units.join(", ")}>
                  {cap.failed_units.join(", ")}
                </div>
              ) : null}
            </div>
          ),
      });
    }
  }

  if (capabilities.docker) {
    const cap = capabilities.docker;
    const status = normStatus(cap.status);
    if (status !== "unsupported") {
      items.push({
        key: "docker",
        title: "Docker",
        status,
        note: cap.note,
        body:
          status === "unprivileged" ? null : (
            <div className="flex items-center justify-between font-mono text-xs tabular-nums">
              <span className="text-fg-tertiary">{t("nodes.cap.containers")}</span>
              <span className="text-fg">
                {cap.running} {t("nodes.cap.running")} / {cap.stopped} {t("nodes.cap.stopped")} ({cap.total})
              </span>
            </div>
          ),
      });
    }
  }

  if (capabilities.kube) {
    const cap = capabilities.kube;
    const status = normStatus(cap.status);
    if (status !== "unsupported") {
      items.push({
        key: "kube",
        title: "Kubernetes",
        status,
        note: cap.note,
        body:
          status === "unprivileged" ? null : (
            <div className="flex flex-col gap-1 font-mono text-xs tabular-nums">
              {cap.node_ready !== undefined ? (
                <div className="flex items-center justify-between">
                  <span className="text-fg-tertiary">{t("nodes.cap.kubeNode")}</span>
                  <span className="text-fg">{cap.node_ready ? "Ready" : "NotReady"}</span>
                </div>
              ) : null}
              {cap.pod_count !== undefined ? (
                <div className="flex items-center justify-between">
                  <span className="text-fg-tertiary">Pods</span>
                  <span className="text-fg">{cap.pod_count}</span>
                </div>
              ) : null}
            </div>
          ),
      });
    }
  }

  if (capabilities.thermal) {
    const cap = capabilities.thermal;
    const status = normStatus(cap.status);
    if (status !== "unsupported") {
      items.push({
        key: "thermal",
        title: t("nodes.cap.thermal"),
        status,
        note: cap.note,
        body:
          status === "unprivileged" ? null : (
            <div className="flex flex-col gap-1 font-mono text-xs tabular-nums">
              {cap.max_temp_c !== undefined ? (
                <div className="flex items-center justify-between">
                  <span className="truncate text-fg-tertiary">{cap.hot_sensor || t("nodes.cap.maxTemp")}</span>
                  <span className="font-semibold text-fg">{cap.max_temp_c.toFixed(1)} °C</span>
                </div>
              ) : null}
              {cap.sensors && cap.sensors.length > 0 ? (
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-2xs text-fg-tertiary">
                  {cap.sensors.slice(0, 4).map((s) => (
                    <span key={s.name}>
                      {s.name} {s.temp_c.toFixed(0)}°C
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ),
      });
    }
  }

  if (capabilities.gpu) {
    const cap = capabilities.gpu;
    const status = normStatus(cap.status);
    if (status !== "unsupported") {
      items.push({
        key: "gpu",
        title: "GPU",
        status,
        note: cap.note,
        body:
          status === "unprivileged" ? null : (
            <div className="flex flex-col gap-1.5 font-mono text-xs tabular-nums">
              {(cap.devices ?? []).map((dev, idx) => (
                <div key={dev.name + "-" + idx} className="flex flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-fg">{dev.name}</span>
                    <span className="shrink-0 text-fg-secondary">
                      {dev.util_pct !== undefined ? dev.util_pct.toFixed(0) + "%" : "—"}
                      {dev.temp_c !== undefined ? " · " + dev.temp_c.toFixed(0) + "°C" : ""}
                    </span>
                  </div>
                  {dev.mem_used_bytes !== undefined && dev.mem_total_bytes !== undefined ? (
                    <div className="text-2xs text-fg-tertiary">
                      VRAM {fmtBytes(dev.mem_used_bytes)} / {fmtBytes(dev.mem_total_bytes)}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ),
      });
    }
  }

  if (capabilities.smart) {
    const cap = capabilities.smart;
    const status = normStatus(cap.status);
    if (status !== "unsupported") {
      items.push({
        key: "smart",
        title: "SMART / NVMe",
        status,
        note: cap.note,
        body:
          status === "unprivileged" ? null : (
            <div className="flex flex-col gap-1 font-mono text-xs tabular-nums">
              {(cap.disks ?? []).map((disk) => (
                <div key={disk.device} className="flex items-center justify-between gap-2">
                  <span className="truncate text-fg" title={disk.model || disk.device}>
                    {disk.device}
                    {disk.model ? " · " + disk.model : ""}
                  </span>
                  <span className="shrink-0 text-fg-secondary">
                    {disk.healthy === false ? "WARN" : disk.healthy === true ? "OK" : disk.state ?? "—"}
                    {disk.temp_c !== undefined ? " · " + disk.temp_c.toFixed(0) + "°C" : ""}
                  </span>
                </div>
              ))}
            </div>
          ),
      });
    }
  }

  if (capabilities.power) {
    const cap = capabilities.power;
    const status = normStatus(cap.status);
    if (status !== "unsupported") {
      items.push({
        key: "power",
        title: t("nodes.cap.power"),
        status,
        note: cap.note,
        body:
          status === "unprivileged" ? null : (
            <div className="flex items-center justify-between font-mono text-xs tabular-nums">
              <span className="text-fg-tertiary">
                {cap.on_battery ? t("nodes.cap.onBattery") : t("nodes.cap.acPower")}
              </span>
              <span className="text-fg">
                {cap.capacity_pct !== undefined ? cap.capacity_pct.toFixed(0) + "%" : "—"}
              </span>
            </div>
          ),
      });
    }
  }

  if (items.length === 0) return null;

  return (
    <section data-sentinel-capabilities="" aria-label={t("nodes.cap.title")} className="mb-6">
      <Card as="div" className="backdrop-blur-(--surface-blur)">
        <CardHeader title={t("nodes.cap.title")} />
        <CardBody>
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 compact:grid-cols-2 wide:grid-cols-3">
            {items.map((item) => (
              <div
                key={item.key}
                data-capability-item={item.key}
                data-capability-status={item.status}
                className="flex flex-col gap-1.5 border-t border-line-subtle/45 pt-3 first:border-t-0 first:pt-0 compact:first:border-t compact:first:pt-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-fg">{item.title}</span>
                  <Badge tone={statusTone(item.status)}>
                    {t(STATUS_LABEL_KEY[item.status])}
                  </Badge>
                </div>
                {item.status === "unprivileged" ? (
                  <p className="text-2xs leading-relaxed text-fg-tertiary">
                    {item.note || t("nodes.cap.unprivilegedHint")}
                  </p>
                ) : (
                  <>
                    {item.body}
                    {item.note && item.status === "degraded" ? (
                      <p className="text-2xs text-state-warning">{item.note}</p>
                    ) : null}
                  </>
                )}
              </div>
            ))}
          </div>
        </CardBody>
      </Card>
    </section>
  );
}
