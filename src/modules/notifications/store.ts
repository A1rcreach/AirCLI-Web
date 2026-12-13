import type { Notification, NotificationSource } from "./source";

export interface InboxState {
  unread: number;
  items: readonly Notification[];
  loaded: boolean;
}

const PAGE = 50;

/** 收件箱的唯一状态：顶栏铃铛与 /notifications 页共用。v1 无推送：进入、焦点、授权修订号变化、自己的操作之后刷新。 */
export class InboxStore {
  private state: InboxState = { unread: 0, items: [], loaded: false };
  private listeners = new Set<() => void>();
  constructor(private readonly source: NotificationSource) {}
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };
  getState = () => this.state;
  private set(next: InboxState) {
    this.state = next;
    this.listeners.forEach((l) => l());
  }
  async refresh() {
    try {
      const [count, items] = await Promise.all([this.source.count(), this.source.list(PAGE)]);
      this.set({ unread: count.unread, items, loaded: true });
    } catch {
      /* 拉取失败保留上次状态；连接状态由权限模块显示 */
    }
  }
  async read(ids: readonly number[]) {
    await this.source.read(ids);
    await this.refresh();
  }
  async readAll() {
    await this.source.readAll();
    await this.refresh();
  }
}
