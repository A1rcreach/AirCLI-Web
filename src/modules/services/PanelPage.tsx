import { useServiceDetail } from "./service-detail-context";
import { ExtPanel } from "./ExtPanel";
import { RUNTIME_PANELS } from "./model";
import { UnitPanel } from "./UnitPanel";

/** /services/$name/x/$panel：systemd 的 unit 面板是前端自己的页（读 service.unit），其余是运行时声明的面板（capabilities.panels） */
export function PanelPage({ panel }: { panel: string }) {
  const { detail } = useServiceDetail();
  return (RUNTIME_PANELS[detail.info.runtime] ?? []).includes(panel) ? <UnitPanel /> : <ExtPanel panel={panel} />;
}
