import { useAccessState } from "../../access";
import { useI18n } from "../../i18n/i18n-context";
import { ScrollRegion } from "../../layout/ScrollRegion";
import { DashboardToolbar } from "./DashboardToolbar";
import { KpiStrip } from "./KpiStrip";
import { DashboardPanelGrid } from "./PanelGrid";
import { useDashboardData } from "./use-dashboard-data";

/**
 * 独立大盘看板页（/dashboard）：
 * 严格遵循“无固定骨架”原则——不套用 PageScaffold，模块自身完全掌控布局：
 * 顶部紧凑实时控制条 + 全宽流式监控画布 + 可定制 12 列高密度可视化面板网格。
 * 数据聚合见 use-dashboard-data.ts；控制条、KPI 条与面板网格分别由独立组件渲染。
 */
export function DashboardPage() {
  const { t } = useI18n();
  const { online } = useAccessState();
  const data = useDashboardData();
  const { prefs, nodeOptions, effectiveNodeId } = data;

  const selectedNodeLabel =
    effectiveNodeId === "all"
      ? t("dashboard.nodes.all")
      : (nodeOptions.find((n) => n.id === effectiveNodeId)?.name ?? effectiveNodeId);

  const title = t("module.dashboard");

  return (
    <div data-dashboard-canvas="" className="flex min-h-0 min-w-0 flex-1 flex-col">
      {/* 顶部紧凑实时控制条（模块自持，不套 PageScaffold） */}
      <DashboardToolbar
        online={online}
        lastUpdated={data.lastUpdated}
        refreshing={data.refreshing}
        onManualRefresh={() => void data.handleManualRefresh()}
        prefs={prefs}
        nodeOptions={nodeOptions}
        effectiveNodeId={effectiveNodeId}
        selectedNodeLabel={selectedNodeLabel}
        hiddenSet={data.hiddenSet}
      />

      {/* 全宽流式监控画布 */}
      <ScrollRegion label={title} restorationId="dashboard" className="px-4 py-4">
        <div className="flex flex-col gap-3.5">
          {/* 核心 KPI 实时条 */}
          <KpiStrip
            kpi={data.kpi}
            nodesAllowed={data.nodesAllowed}
            servicesAllowed={data.servicesAllowed}
            certsAllowed={data.certsAllowed}
          />

          {/* 可组合大盘面板网格 */}
          <DashboardPanelGrid data={data} selectedNodeLabel={selectedNodeLabel} />
        </div>
      </ScrollRegion>
    </div>
  );
}
