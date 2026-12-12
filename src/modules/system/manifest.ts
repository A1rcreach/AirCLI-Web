import { Settings2 } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const systemModule: ModuleManifest = {
  id: "system",
  path: "/system",
  titleKey: "module.system",
  descriptionKey: "module.system.desc",
  icon: Settings2,
  group: "system",
  readPermission: "system.read",
  sections: [
    { title: { "zh-CN": "守护进程", en: "Daemon" }, items: [{ "zh-CN": "守护进程设置（机器侧）", en: "Daemon settings (machine side)" }, { "zh-CN": "版本、socket、链路状态", en: "Version, socket, link state" }] },
    { title: { "zh-CN": "CTL 服务", en: "CTL service" }, items: [{ "zh-CN": "系统设置（与 airctl system settings 同一套）", en: "System settings (same as airctl system settings)" }, { "zh-CN": "web.read_only、锁定规则、OIDC 宽限期", en: "web.read_only, lockout rules, OIDC grace" }] },
    { title: { "zh-CN": "插件", en: "Plugins" }, items: [{ "zh-CN": "已安装插件、接口指纹校验结果", en: "Installed plugins, contract fingerprint check" }] },
  ],
};
