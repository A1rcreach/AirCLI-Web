import { Activity } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const monitoringModule: ModuleManifest = {
  id: "monitoring",
  path: "/monitoring",
  titleKey: "module.monitoring",
  descriptionKey: "module.monitoring.desc",
  icon: Activity,
  group: "observe",
  readPermission: "monitor.read",
  sections: [
    { title: { "zh-CN": "指标", en: "Metrics" }, items: [{ "zh-CN": "CPU、内存、磁盘、网络", en: "CPU, memory, disk, network" }, { "zh-CN": "服务级指标", en: "Per-service metrics" }] },
    { title: { "zh-CN": "健康检查与告警", en: "Health & alerts" }, items: [{ "zh-CN": "检查项、阈值、最近状态", en: "Checks, thresholds, recent status" }] },
  ],
};
