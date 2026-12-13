import { Waypoints } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const gatewayModule: ModuleManifest = {
  id: "gateway",
  path: "/gateway",
  titleKey: "module.gateway",
  descriptionKey: "module.gateway.desc",
  icon: Waypoints,
  group: "edge",
  readPermission: "gateway.status",
  sections: [
    { title: { "zh-CN": "网关状态", en: "Gateway status" }, items: [{ "zh-CN": "gateway.unit（默认 airctl-gateway.service）：供应者进程", en: "gateway.unit (default airctl-gateway.service): the provider process" }, { "zh-CN": "子进程监管：generation、子进程状态、崩溃次数、退避", en: "Child supervision: generation, child state, crash count, backoff" }, { "zh-CN": "各站点证书：证书名、指纹、到期、落位状态", en: "Site certificates: name, fingerprint, expiry, placement" }] },
    { title: { "zh-CN": "站点", en: "Sites" }, items: [{ "zh-CN": "域名、上游、引用的证书名", en: "Hosts, upstreams, referenced certificate" }, { "zh-CN": "新增 / 编辑站点；改动先写 ctl.db，gateway.apply 才生效", en: "Create / edit sites; changes are stored first and take effect on gateway.apply" }] },
    { title: { "zh-CN": "事件", en: "Events" }, items: [{ "zh-CN": "applied、load_failed、rolled_back、rollback_failed（附修复命令）", en: "applied, load_failed, rolled_back, rollback_failed (with the fix command)" }, { "zh-CN": "placement_failed、placement_recovered", en: "placement_failed, placement_recovered" }] },
  ],
};
