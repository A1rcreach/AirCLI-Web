import { Bell } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const notificationsModule: ModuleManifest = {
  id: "notifications",
  path: "/notifications",
  titleKey: "module.notifications",
  descriptionKey: "module.notifications.desc",
  icon: Bell,
  group: "observe",
  readPermission: "notification.read",
  sections: [
    { title: { "zh-CN": "渠道", en: "Channels" }, items: [{ "zh-CN": "邮件、Webhook 等渠道配置", en: "Email, webhook channels" }] },
    { title: { "zh-CN": "规则与记录", en: "Rules & history" }, items: [{ "zh-CN": "订阅规则", en: "Subscription rules" }, { "zh-CN": "发送记录与失败重试", en: "Delivery history and retries" }] },
  ],
};
