import { inbox as inboxZh } from "../zh-CN/inbox";

export const inbox: Record<keyof typeof inboxZh, string> = {
  "inbox.title": "Notifications",
  "inbox.bell": "Notifications",
  "inbox.bellUnread": "Notifications ({count} unread)",
  "inbox.readAll": "Mark all read",
  "inbox.markRead": "Mark read",
  "inbox.topic.access": "Access",
  "inbox.topic.cert": "Certificates",
  "inbox.topic.control": "Control service",
  "inbox.topic.gateway": "Gateway",
  "inbox.topic.journal": "Operation journal",
  "inbox.topic.monitor": "Monitoring",
  "inbox.topic.secret": "Secrets",
  "inbox.topic.node": "Nodes",
  "inbox.topic.notify": "Alert delivery",
  "inbox.topic.service": "Services",
  "inbox.severity.critical": "Critical",
  "inbox.node": "Source node",
  "inbox.empty": "No notifications",
  "inbox.viewAll": "View all",
  "inbox.summary": "{unread} unread · {total} total",
};
