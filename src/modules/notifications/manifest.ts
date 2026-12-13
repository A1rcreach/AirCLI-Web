import { Bell } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const notificationsModule: ModuleManifest = {
  id: "notifications",
  path: "/notifications",
  titleKey: "module.notifications",
  descriptionKey: "module.notifications.desc",
  icon: Bell,
  group: "observe",
  readPermission: "notify.list",
  sections: [
    { title: { "zh-CN": "站内收件箱", en: "Inbox" }, items: [{ "zh-CN": "标题、严重程度、主题、对象、次数、最近时间", en: "Title, severity, topic, subject, count, last seen" }, { "zh-CN": "标为已读 / 未读、全部标为已读", en: "Mark read / unread, mark all read" }, { "zh-CN": "未读数显示在顶栏", en: "Unread count in the top bar" }] },
  ],
};
