import type { CtlTransport } from "../../ctl";

export type Severity = "info" | "warn" | "error";

export interface Notification {
  id: number;
  topic: string;
  severity: Severity;
  subject: string;
  title: string;
  body: string;
  count: number;
  lastAt: number;
  read: boolean;
}

/** 站内收件箱的数据源：唯一实现调用后端现有的 notify.count / list / read / read_all；测试用 notifications/testing 的替身。 */
export interface NotificationSource {
  count(): Promise<{ total: number; unread: number }>;
  list(limit: number): Promise<readonly Notification[]>;
  read(ids: readonly number[]): Promise<void>;
  readAll(): Promise<void>;
}

interface WireNotification { id: number; topic: string; severity: Severity; subject: string; title: string; body: string; count: number; last_at: number; read: boolean }

export function createCtlNotificationSource(transport: CtlTransport): NotificationSource {
  return {
    async count() {
      const { result } = await transport.call<{ total: number; unread: number }>("notify.count");
      return { total: result.total, unread: result.unread };
    },
    async list(limit) {
      const { result } = await transport.call<{ notifications: WireNotification[] }>("notify.list", { limit });
      return result.notifications.map((n) => ({ id: n.id, topic: n.topic, severity: n.severity, subject: n.subject, title: n.title, body: n.body, count: n.count, lastAt: n.last_at, read: n.read }));
    },
    async read(ids) {
      await transport.call("notify.read", { ids });
    },
    async readAll() {
      await transport.call("notify.read_all");
    },
  };
}
