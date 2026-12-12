import { Waypoints } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const gatewayModule: ModuleManifest = {
  id: "gateway",
  path: "/gateway",
  titleKey: "module.gateway",
  descriptionKey: "module.gateway.desc",
  icon: Waypoints,
  group: "edge",
  readPermission: "gateway.read",
  sections: [
    { title: { "zh-CN": "网关状态", en: "Gateway status" }, items: [{ "zh-CN": "gateway.unit（默认 gateway-caddy.service）状态", en: "gateway.unit (default gateway-caddy.service) state" }, { "zh-CN": "管理 socket 连接、最近一次热加载", en: "Admin socket, last hot reload" }] },
    { title: { "zh-CN": "站点", en: "Sites" }, items: [{ "zh-CN": "域名、上游、TLS 来源", en: "Host, upstream, TLS source" }, { "zh-CN": "新增 / 编辑站点表单", en: "Create / edit site form" }] },
    { title: { "zh-CN": "配置预览", en: "Config preview" }, items: [{ "zh-CN": "渲染后的 Caddyfile / JSON，只读，等宽", en: "Rendered config, read-only, monospace" }, { "zh-CN": "先回执再重启的说明", en: "Ack-then-restart explanation" }] },
  ],
};
