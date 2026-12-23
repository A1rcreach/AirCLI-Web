import type { ControlTransport } from "../../control";
import type { BackendText } from "../../i18n/backend-text";
import { isSeverity, type Severity } from "../../primitive/status";

export type { Severity };

export interface Notification {
  id: number;
  nodeId?: string;
  topic: string;
  severity: Severity;
  subject: string;
  title: BackendText;
  body: BackendText;
  count: number;
  lastAt: number;
  read: boolean;
}

export interface NotificationSource {
  count(): Promise<{ total: number; unread: number }>;
  list(limit: number): Promise<readonly Notification[]>;
  read(ids: readonly number[]): Promise<void>;
  readAll(): Promise<void>;
}

interface WireNotification {
  id: number;
  node_id?: string;
  topic: string;
  severity: string;
  subject: string;
  title: BackendText;
  body: BackendText;
  count: number;
  last_at: number;
  read: boolean;
}

export function createControlNotificationSource(transport: ControlTransport): NotificationSource {
  return {
    async count() {
      const { result } = await transport.call<{ total: number; unread: number }>("notify.count");
      return { total: result.total, unread: result.unread };
    },
    async list(limit) {
      const { result } = await transport.call<{ notifications: WireNotification[] }>("notify.list", { limit });
      return result.notifications.map((n) => ({
        id: n.id,
        nodeId: n.node_id || undefined,
        topic: n.topic,
        severity: isSeverity(n.severity) ? n.severity : "info",
        subject: n.subject,
        title: n.title,
        body: n.body,
        count: n.count,
        lastAt: n.last_at,
        read: n.read,
      }));
    },
    async read(ids) {
      await transport.call("notify.read", { ids });
    },
    async readAll() {
      await transport.call("notify.read_all");
    },
  };
}
