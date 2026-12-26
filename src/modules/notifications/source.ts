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

function parseSeverity(raw: string): Severity {
  if (isSeverity(raw)) return raw;
  throw new Error(`Invalid notification severity: ${raw}`);
}

export function createControlNotificationSource(transport: ControlTransport): NotificationSource {
  return {
    async count() {
      const { result } = await transport.call("notify.count");
      return { total: result.total, unread: result.unread };
    },
    async list(limit) {
      const { result } = await transport.call("notify.list", { unread_only: false, topic: "", severity: "", before_id: 0, limit });
      return result.notifications.map((n) => ({
        id: n.id,
        nodeId: n.node_id || undefined,
        topic: n.topic,
        severity: parseSeverity(n.severity),
        subject: n.subject,
        title: n.title,
        body: n.body,
        count: n.count,
        lastAt: n.last_at,
        read: n.read,
      }));
    },
    async read(ids) {
      await transport.call("notify.read", { ids: [...ids] });
    },
    async readAll() {
      await transport.call("notify.read_all");
    },
  };
}

declare module "../../ports/sources-context" {
  interface AppSourceRegistry {
    notifications: NotificationSource;
  }
}
