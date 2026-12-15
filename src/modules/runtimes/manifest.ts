import { Cpu } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const runtimesModule: ModuleManifest = {
  id: "runtimes",
  path: "/runtimes",
  titleKey: "module.runtimes",
  descriptionKey: "module.runtimes.desc",
  icon: Cpu,
  group: "system",
  requires: null,
  waitsFor: "S1",
  sections: [
    { title: { "zh-CN": "运行时", en: "Runtimes" }, items: [{ "zh-CN": "systemd / Docker / Kubernetes 四态：未安装、已停止、不可达、就绪", en: "systemd / Docker / Kubernetes: not installed, stopped, unreachable, ready" }, { "zh-CN": "未安装给官方文档链接；已停止可按住确认启动（runtime.start）", en: "Docs link when missing; hold-to-start when stopped (runtime.start)" }] },
  ],
};
