import { Activity } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const monitoringModule: ModuleManifest = {
  id: "monitoring",
  path: "/monitoring",
  titleKey: "module.monitoring",
  descriptionKey: "module.monitoring.desc",
  icon: Activity,
  group: "observe",
  readPermission: "monitor.items",
  sections: [
    { title: { "zh-CN": "受管根目录", en: "Managed root" }, items: [{ "zh-CN": "已登记 / 未登记的条目", en: "Registered and unregistered entries" }, { "zh-CN": "外部路径依赖", en: "External path dependencies" }] },
    { title: { "zh-CN": "发现", en: "Findings" }, items: [{ "zh-CN": "每次扫描的发现，按严重程度列出", en: "Findings of each scan, by severity" }] },
    { title: { "zh-CN": "扫描与检查", en: "Scan & check" }, items: [{ "zh-CN": "立即扫描（monitor.scan）", en: "Scan now (monitor.scan)" }, { "zh-CN": "检查单个路径（monitor.check）", en: "Check one path (monitor.check)" }] },
  ],
};
