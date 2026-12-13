import { LayoutDashboard } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const overviewModule: ModuleManifest = {
  id: "overview",
  path: "/overview",
  titleKey: "module.overview",
  descriptionKey: "module.overview.desc",
  icon: LayoutDashboard,
  group: "operate",
  requires: "system.status",
  sections: [
    { title: { "zh-CN": "健康摘要", en: "Health summary" }, items: [{ "zh-CN": "CTL 服务与守护进程连接状态", en: "CTL and daemon connectivity" }, { "zh-CN": "服务运行数 / 异常数", en: "Running / failing services" }, { "zh-CN": "即将到期证书", en: "Certificates expiring soon" }] },
    { title: { "zh-CN": "最近活动", en: "Recent activity" }, items: [{ "zh-CN": "最近 20 条审计事件", en: "Latest 20 audit events" }, { "zh-CN": "未读通知", en: "Unread notifications" }] },
    { title: { "zh-CN": "快捷操作", en: "Quick actions" }, items: [{ "zh-CN": "按权限显示可用操作，不可用的写明原因", en: "Actions by permission, unavailable ones explained" }] },
  ],
};
