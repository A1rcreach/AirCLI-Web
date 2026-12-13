import { Puzzle } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const pluginsModule: ModuleManifest = {
  id: "plugins",
  path: "/plugins",
  titleKey: "module.plugins",
  descriptionKey: "module.plugins.desc",
  icon: Puzzle,
  group: "system",
  readPermission: "plugin.list",
  sections: [
    { title: { "zh-CN": "插件清单", en: "Plugins" }, items: [{ "zh-CN": "状态、版本、待批准徽标、受限原因", en: "State, version, pending badge, restriction reason" }, { "zh-CN": "详情：权限、版本、历史（?plugin=&tab=）", en: "Detail: permissions, versions, history (?plugin=&tab=)" }] },
  ],
};
