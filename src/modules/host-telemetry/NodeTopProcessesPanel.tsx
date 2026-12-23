import { useState } from "react";
import { Activity, RefreshCw, ShieldAlert } from "lucide-react";
import { useNodeTopProcesses } from "../../api";
import { describeCause, useAvailability } from "../../access";
import { useI18n } from "../../i18n/i18n-context";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { Button } from "../../components/base/Button";
import { Badge } from "../../components/base/Badge";
import { fmtBytes } from "./node-telemetry-format";

export interface NodeTopProcessesPanelProps {
  readonly nodeId: string;
  readonly online: boolean;
}

/**
 * Sentinel 按需 Top N 进程面板：
 * - 仅在用户主动打开或点击刷新时触发一次 node.telemetry.top，绝不后台轮询；
 * - 支持 CPU / 内存 Top N 切换并展示受管服务归属标签；
 * - 非 admin 权限被拒绝时优雅提示，不报错。
 */
export function NodeTopProcessesPanel({ nodeId, online }: NodeTopProcessesPanelProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const [open, setOpen] = useState(false);
  const [sortBy, setSortBy] = useState<"cpu" | "mem">("cpu");
  const top = useNodeTopProcesses(nodeId);
  const avail = useAvailability("node.telemetry.top", nodeId);

  if (!online) return null;

  const isUnavailable = avail.state === "unavailable";
  const denied = top.denied || isUnavailable;

  const handleOpen = () => {
    setOpen(true);
    void top.fetchTop(10);
  };

  const rows = top.data ? (sortBy === "cpu" ? top.data.by_cpu : top.data.by_mem) : [];

  return (
    <section data-sentinel-top="" aria-label={t("nodes.top.title")} className="mb-6">
      <Card as="div" className="backdrop-blur-(--surface-blur)">
        <CardHeader
          title={
            <span className="inline-flex items-center gap-2">
              <Activity aria-hidden className="size-3.5 text-fg-tertiary" />
              <span>{t("nodes.top.title")}</span>
            </span>
          }
          actions={
            !open ? (
              <Button
                size="sm"
                unavailableReason={isUnavailable ? describeCause(avail.cause, i18n) : undefined}
                onClick={handleOpen}
              >
                {t("nodes.top.open")}
              </Button>
            ) : !denied ? (
              <div className="flex items-center gap-2">
                <div role="group" className="inline-flex rounded-lg border border-line-subtle bg-inset/70 p-0.5 text-xs">
                  <button
                    type="button"
                    aria-pressed={sortBy === "cpu"}
                    onClick={() => setSortBy("cpu")}
                    className={
                      sortBy === "cpu"
                        ? "rounded-md bg-(--card-bg) px-2 py-0.5 font-medium text-fg shadow-(--card-shadow)"
                        : "rounded-md px-2 py-0.5 text-fg-tertiary hover:text-fg"
                    }
                  >
                    CPU
                  </button>
                  <button
                    type="button"
                    aria-pressed={sortBy === "mem"}
                    onClick={() => setSortBy("mem")}
                    className={
                      sortBy === "mem"
                        ? "rounded-md bg-(--card-bg) px-2 py-0.5 font-medium text-fg shadow-(--card-shadow)"
                        : "rounded-md px-2 py-0.5 text-fg-tertiary hover:text-fg"
                    }
                  >
                    {t("nodes.telemetry.memory")}
                  </button>
                </div>
                <Button
                  size="sm"
                  icon={<RefreshCw aria-hidden className={top.loading ? "size-3.5 animate-spin" : "size-3.5"} />}
                  disabled={top.loading}
                  onClick={() => void top.fetchTop(10)}
                >
                  {t("nodes.top.refresh")}
                </Button>
              </div>
            ) : undefined
          }
        />
        {open ? (
          <CardBody>
            {denied ? (
              <div className="flex items-center gap-2 text-xs text-fg-tertiary">
                <ShieldAlert aria-hidden className="size-4 shrink-0 text-fg-tertiary" />
                <span>{t("nodes.top.denied")}</span>
              </div>
            ) : top.error ? (
              <p className="text-xs text-state-danger">{top.error instanceof Error ? top.error.message : String(top.error)}</p>
            ) : top.loading && rows.length === 0 ? (
              <p className="text-xs text-fg-tertiary">{t("nodes.top.loading")}</p>
            ) : rows.length === 0 ? (
              <p className="text-xs text-fg-tertiary">{t("nodes.top.empty")}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-line-subtle/60 text-2xs uppercase tracking-wider text-fg-tertiary">
                      <th className="py-1.5 pr-3 font-medium">PID</th>
                      <th className="py-1.5 pr-3 font-medium">{t("nodes.top.process")}</th>
                      <th className="py-1.5 pr-3 font-medium">{t("nodes.top.state")}</th>
                      <th className="py-1.5 pr-3 text-right font-medium">CPU%</th>
                      <th className="py-1.5 text-right font-medium">RSS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle/40 font-mono tabular-nums">
                    {rows.map((p) => (
                      <tr key={p.pid} className="hover:bg-hover/40">
                        <td className="py-2 pr-3 text-fg-tertiary">{p.pid}</td>
                        <td className="py-2 pr-3">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-fg">{p.comm}</span>
                            {p.service_name ? (
                              <Badge tone="info">{p.service_name}</Badge>
                            ) : null}
                          </div>
                        </td>
                        <td className="py-2 pr-3 text-fg-tertiary">{p.state}</td>
                        <td className="py-2 pr-3 text-right font-semibold text-fg">{p.cpu_pct.toFixed(1)}%</td>
                        <td className="py-2 text-right text-fg-secondary">{fmtBytes(p.rss_bytes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        ) : null}
      </Card>
    </section>
  );
}
