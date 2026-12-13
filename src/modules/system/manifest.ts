import { Info } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const systemModule: ModuleManifest = {
  id: "system",
  path: "/system",
  titleKey: "module.system",
  descriptionKey: "module.system.desc",
  icon: Info,
  group: "system",
  readPermission: "system.config.show",
  sections: [
    { title: { "zh-CN": "守护进程", en: "Daemon" }, items: [{ "zh-CN": "版本、socket、各链路的证书代次", en: "Version, socket, certificate generation of each link" }, { "zh-CN": "守护进程配置文件设置（机器侧，只读）", en: "Daemon config-file settings (machine side, read-only)" }] },
    { title: { "zh-CN": "CTL 服务", en: "CTL service" }, items: [{ "zh-CN": "配置文件设置（system.config.show，只读），含 web.read_only", en: "Config-file settings (system.config.show, read-only), including web.read_only" }, { "zh-CN": "可修改的系统配置项在 设置 → 系统", en: "Editable system settings live in Settings → System" }] },
  ],
};
