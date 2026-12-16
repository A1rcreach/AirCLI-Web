import { useServiceDetail } from "./service-detail-context";
import { ExtPanel } from "./ExtPanel";
import { frontPanels } from "./model";
import { UnitPanel } from "./UnitPanel";
import { ComposeFiles } from "./ComposeFiles";
import { BackupPanel } from "./BackupPanel";

/**
 * /services/$name/x/$panel：前端自己的页签（systemd 的 unit、compose 项目的文件、容器的备份），
 * 其余是运行时声明的面板（capabilities.panels）
 */
export function PanelPage({ panel }: { panel: string }) {
  const { detail } = useServiceDetail();
  const own = frontPanels(detail.info).find((p) => p === panel);
  return own === "systemd.unit" ? <UnitPanel /> : own === "compose.files" ? <ComposeFiles /> : own === "docker.backup" ? <BackupPanel /> : <ExtPanel panel={panel} />;
}
