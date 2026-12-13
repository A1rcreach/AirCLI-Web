import { ScrollText } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const auditModule: ModuleManifest = {
  id: "audit",
  path: "/audit",
  titleKey: "module.audit",
  descriptionKey: "module.audit.desc",
  icon: ScrollText,
  group: "security",
  readPermission: "audit.authz.list",
  sections: [
    { title: { "zh-CN": "审计日志", en: "Audit log" }, items: [{ "zh-CN": "时间、账号、入口（网页 / CLI）、操作、结果", en: "Time, account, client (web / CLI), action, result" }, { "zh-CN": "哈希链校验状态", en: "Hash-chain verification" }] },
    { title: { "zh-CN": "事件详情", en: "Event detail" }, items: [{ "zh-CN": "请求参数、判定依据（explain）", en: "Parameters, decision explanation" }] },
  ],
};
