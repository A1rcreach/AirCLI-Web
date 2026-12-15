import type { Notification, NotificationSource } from "./source";

/** 测试替身（运行时代码不得引用）。 */
export function createTestNotificationSource(items: Notification[] = []) {
  let list = [...items];
  const source: NotificationSource & { items: () => readonly Notification[] } = {
    items: () => list,
    count: async () => ({ total: list.length, unread: list.filter((n) => !n.read).length }),
    list: async (limit) => list.slice(0, limit),
    read: async (ids) => void (list = list.map((n) => (ids.includes(n.id) ? { ...n, read: true } : n))),
    readAll: async () => void (list = list.map((n) => ({ ...n, read: true }))),
  };
  return source;
}

export function notification(id: number, over: Partial<Notification> = {}): Notification {
  return { id, topic: "cert.expiring", severity: "warning", subject: "example.com", title: { key: "notify.cert.expiring.title", args: { name: "cert-" + id, not_after: "2026-12-20T00:00:00Z" } }, body: { key: "" }, count: 1, lastAt: 1765600000 + id, read: false, ...over };
}
