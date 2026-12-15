import { Boxes } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const servicesModule: ModuleManifest = {
  id: "services",
  path: "/services",
  titleKey: "module.services",
  descriptionKey: "module.services.desc",
  icon: Boxes,
  group: "operate",
  requires: "service.list",
  waitsFor: "S1",
  sections: [
    { title: { "zh-CN": "服务列表", en: "Service list" }, items: [{ "zh-CN": "名称、类型（原生收编 / 内置）、状态、开机启用", en: "Name, kind (adopted / built-in), state, enabled" }, { "zh-CN": "筛选：状态、类型、标签", en: "Filters: state, kind, tags" }] },
    { title: { "zh-CN": "服务详情", en: "Service detail" }, items: [{ "zh-CN": "unit 来源：厂商原件 + drop-in，或 airctl 底座 unit", en: "Unit origin: vendor unit + drop-in, or airctl base unit" }, { "zh-CN": "50-airctl.conf 内容与差异", en: "50-airctl.conf content and diff" }, { "zh-CN": "最近日志（独立滚动）", en: "Recent logs (own scroll)" }] },
    { title: { "zh-CN": "操作", en: "Actions" }, items: [{ "zh-CN": "启动 / 停止 / 重启（点击 + 确认气泡）", en: "Start / stop / restart (click + bubble)" }, { "zh-CN": "卸载收编：勾选是否重启，按住确认", en: "Un-adopt: restart checkbox, hold to confirm" }] },
  ],
};
