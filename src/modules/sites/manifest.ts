import { Waypoints } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const sitesModule: ModuleManifest = {
  id: "sites",
  path: "/sites",
  titleKey: "module.sites",
  descriptionKey: "module.sites.desc",
  icon: Waypoints,
  group: "edge",
  requires: "gateway.status",
  waitsFor: "G-2",
  sections: [
    { title: { "zh-CN": "网关状态", en: "Gateway status" }, items: [{ "zh-CN": "网关是 CTL 的子进程（沙箱内的 Caddy），没有自己的 unit", en: "The gateway is a child process of CTL (sandboxed Caddy) with no unit of its own" }, { "zh-CN": "进程相位、代号、PID、连续重启次数、下次重试时间、沙箱 ABI", en: "Process phase, generation, PID, consecutive restarts, next retry, sandbox ABI" }, { "zh-CN": "各站点证书：证书名、指纹、到期、落位状态", en: "Site certificates: name, fingerprint, expiry, placement" }] },
    { title: { "zh-CN": "站点", en: "Sites" }, items: [{ "zh-CN": "域名、上游、引用的证书名", en: "Hosts, upstreams, referenced certificate" }, { "zh-CN": "新增 / 编辑站点；改动先写 ctl.db，gateway.apply 才生效", en: "Create / edit sites; changes are stored first and take effect on gateway.apply" }] },
    { title: { "zh-CN": "事件", en: "Events" }, items: [{ "zh-CN": "process_started、process_exited、process_failed、upgraded、upgrade_failed", en: "process_started, process_exited, process_failed, upgraded, upgrade_failed" }, { "zh-CN": "applied、load_failed、rolled_back、rollback_failed", en: "applied, load_failed, rolled_back, rollback_failed" }, { "zh-CN": "placement_failed、placement_recovered", en: "placement_failed, placement_recovered" }] },
  ],
};
