import { SlidersHorizontal } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const settingsModule: ModuleManifest = {
  id: "settings",
  path: "/settings",
  titleKey: "module.settings",
  descriptionKey: "module.settings.desc",
  icon: SlidersHorizontal,
  group: "system",
  requires: null,
  sections: [
    { title: { "zh-CN": "配置面板", en: "Settings panel" }, items: [{ "zh-CN": "个人类别与系统类别，来自 setting.catalog", en: "Personal and system categories from setting.catalog" }, { "zh-CN": "管理员策略 > 用户值 > 默认值", en: "Admin policy > user value > default" }] },
  ],
};
