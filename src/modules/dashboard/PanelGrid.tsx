import type { ReactNode } from "react";
import { TelemetryPanel } from "./panels/TelemetryPanel";
import { NodesMatrixPanel } from "./panels/NodesMatrixPanel";
import { ServicesPanel } from "./panels/ServicesPanel";
import { CertsPanel } from "./panels/CertsPanel";
import { AlertsStreamPanel } from "./panels/AlertsStreamPanel";
import { LayoutGrid, RotateCcw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Card } from "../../components/base/Card";
import { Button } from "../../components/base/Button";
import { resetDashboardPrefs, updateDashboardPrefs, type DashboardPanelId } from "./layout-prefs";
import type { DashboardData } from "./use-dashboard-data";

interface PanelRenderContext {
  data: DashboardData;
  selectedNodeLabel: string;
}

interface PanelDefinition {
  id: DashboardPanelId;
  render: (ctx: PanelRenderContext) => ReactNode;
}

/**
 * 面板注册表：面板 id → 渲染函数（含各自的列跨度）。
 * 新增面板只需在 layout-prefs 的 DEFAULT_PANEL_ORDER 登记 id 并在此追加一项。
 */
const PANEL_REGISTRY: Record<DashboardPanelId, PanelDefinition> = {
  telemetry: {
    id: "telemetry",
    render: ({ data, selectedNodeLabel }) => (
      <TelemetryPanel
        key="telemetry"
        className="inspector:col-span-12"
        seriesByNode={data.seriesByNode}
        selectedNodeId={data.effectiveNodeId}
        selectedNodeLabel={selectedNodeLabel}
        windowMinutes={data.prefs.windowMinutes}
        loading={data.seriesQuery.isPending && data.seriesByNode.size === 0}
        allowed={data.telemetrySeriesAllowed}
        unavailableReason={data.telemetrySeriesAvail.state === "unavailable" ? data.telemetrySeriesAvail.cause : undefined}
      />
    ),
  },
  nodes: {
    id: "nodes",
    render: ({ data }) => (
      <NodesMatrixPanel
        key="nodes"
        className="inspector:col-span-6"
        nodes={data.nodesQuery.data}
        loading={data.nodesQuery.isPending}
        error={data.nodesQuery.isError}
        allowed={data.nodesAllowed}
        latestTelemetry={data.latestTelemetry}
        selectedNodeId={data.effectiveNodeId}
        onFocusNode={(nodeId) =>
          updateDashboardPrefs({ selectedNodeId: data.effectiveNodeId === nodeId ? "all" : nodeId })
        }
      />
    ),
  },
  services: {
    id: "services",
    render: ({ data }) => (
      <ServicesPanel
        key="services"
        className="inspector:col-span-6"
        services={data.servicesQuery.data}
        loading={data.servicesQuery.isPending}
        error={data.servicesQuery.isError}
        allowed={data.servicesAllowed}
      />
    ),
  },
  certs: {
    id: "certs",
    render: ({ data }) => (
      <CertsPanel
        key="certs"
        className="inspector:col-span-6"
        certs={data.certsQuery.data}
        loading={data.certsQuery.isPending}
        error={data.certsQuery.isError}
        allowed={data.certsAllowed}
        nowSec={data.nowSec}
      />
    ),
  },
  alerts: {
    id: "alerts",
    render: ({ data }) => (
      <AlertsStreamPanel
        key="alerts"
        className="inspector:col-span-6"
        findings={data.findingsQuery.data}
        findingsAllowed={data.findingsAllowed}
        auditItems={data.auditQuery.data?.items}
        auditAllowed={data.auditAllowed}
        nowSec={data.nowSec}
      />
    ),
  },
};

/** 可组合大盘面板网格：按用户排序渲染可见面板；全部隐藏时给出恢复默认入口 */
export function DashboardPanelGrid({ data, selectedNodeLabel }: { data: DashboardData; selectedNodeLabel: string }) {
  const { t } = useI18n();
  const { visiblePanels } = data;
  return (
    <>
          {visiblePanels.length === 0 ? (
            <Card className="flex flex-col items-center justify-center gap-3 py-14 text-center">
              <LayoutGrid aria-hidden className="size-8 text-fg-tertiary" strokeWidth={1.5} />
              <div className="flex flex-col gap-1">
                <p className="text-sm font-medium text-fg">{t("dashboard.layout.allHidden")}</p>
                <p className="text-xs text-fg-tertiary">{t("dashboard.layout.allHiddenHint")}</p>
              </div>
              <Button size="sm" variant="primary" icon={<RotateCcw aria-hidden className="size-3.5" />} onClick={() => resetDashboardPrefs()}>
                {t("dashboard.layout.reset")}
              </Button>
            </Card>
          ) : (
            <div data-dashboard-grid="" className="grid grid-cols-1 gap-3.5 inspector:grid-cols-12">
              {visiblePanels.map((panelId) => PANEL_REGISTRY[panelId].render({ data, selectedNodeLabel }))}
            </div>
          )}
    </>
  );
}
