import type { CtlTransport } from "../../ctl";

/** 默认角色有新出厂版本时的待处理提示；两处显示（通知中心、角色页横幅）共用这一份状态。 */
export interface FactoryPending {
  role: string;
  fromDigest: string;
  toDigest: string;
  publishedAt: string;
}

export interface FactorySource {
  show(): Promise<FactoryPending | null>;
  dismiss(toDigest: string): Promise<void>;
}

/** 唯一实现：policy.factory.show / policy.factory.dismiss（后端小批次，见设计稿第 9.1 节）。只提示，从不自动应用。 */
export function createCtlFactorySource(transport: CtlTransport): FactorySource {
  return {
    async show() {
      const { result } = await transport.call<{ pending: null | { role: string; from_digest: string; to_digest: string; published_at: string } }>("policy.factory.show");
      const p = result.pending;
      return p ? { role: p.role, fromDigest: p.from_digest, toDigest: p.to_digest, publishedAt: p.published_at } : null;
    },
    async dismiss(toDigest) {
      await transport.call("policy.factory.dismiss", { to_digest: toDigest }, { confirm: "none" });
    },
  };
}

/** 共享状态：一份 pending，订阅者同步刷新。v1 无推送：进入、焦点、授权修订号变化、自己的操作之后刷新。 */
export class FactoryNoticeStore {
  private pending: FactoryPending | null = null;
  private listeners = new Set<() => void>();
  constructor(private readonly source: FactorySource) {}
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };
  get = () => this.pending;
  private set(p: FactoryPending | null) {
    this.pending = p;
    this.listeners.forEach((l) => l());
  }
  async refresh() {
    try {
      this.set(await this.source.show());
    } catch {
      /* 拉取失败保留上次状态；无权时调用方根本不会刷新 */
    }
  }
  async dismiss() {
    if (!this.pending) return;
    await this.source.dismiss(this.pending.toDigest);
    await this.refresh();
  }
}
