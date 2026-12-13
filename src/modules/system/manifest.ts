import { Settings2 } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const systemModule: ModuleManifest = {
  id: "system",
  path: "/system",
  titleKey: "module.system",
  descriptionKey: "module.system.desc",
  icon: Settings2,
  group: "system",
  readPermission: "system.settings.show",
  sections: [
    { title: { "zh-CN": "守护进程", en: "Daemon" }, items: [{ "zh-CN": "版本、socket、各链路的证书代次", en: "Version, socket, certificate generation of each link" }, { "zh-CN": "守护进程自身设置（机器侧）", en: "Daemon settings (machine side)" }] },
    { title: { "zh-CN": "CTL 服务", en: "CTL service" }, items: [{ "zh-CN": "系统设置（与 airctl system settings 同一套）", en: "System settings (same as airctl system settings)" }, { "zh-CN": "web.read_only、登录锁定规则、OIDC 宽限期", en: "web.read_only, lockout rules, OIDC grace period" }, { "zh-CN": "每项的当前值、默认值、修改人和时间", en: "Current value, default, who changed it and when" }] },
  ],
};
