import type { CtlTransport } from "../../ctl";

/**
 * 默认角色 user 有新出厂模板的待处理提示（policy.factory.show，state = pending）；两处显示（通知中心、角色页横幅）共用这一份状态。
 * added / dropped 是重置到新模板会加入、去掉的操作。
 */
export interface FactoryPending {
  role: string;
  /** 新模板的摘要 */
  digest: string;
  /** 发现提示时 user 生效的版本，与现在生效的版本 */
  version: number;
  currentVersion: number;
  added: readonly string[];
  dropped: readonly string[];
}

export interface FactorySource {
  show(): Promise<FactoryPending | null>;
  dismiss(digest: string): Promise<void>;
}

interface Wire { digest: string; version: number; current_version: number; added: string[] | null; dropped: string[] | null; state: "pending" | "dismissed" | "adopted"; decided_by?: string; decided_at?: number }

/** 内置默认角色的名字：出厂模板只有它有（policy_factory 表的 role 只能是 user）。 */
const FACTORY_ROLE = "user";

/** 唯一实现：policy.factory.show / policy.factory.dismiss（后端 044f1de）。只提示，从不自动应用；采纳是 policy.role.reset。 */
export function createCtlFactorySource(transport: CtlTransport): FactorySource {
  return {
    async show() {
      const { result: w } = await transport.call<Wire>("policy.factory.show");
      return w.state === "pending" ? { role: FACTORY_ROLE, digest: w.digest, version: w.version, currentVersion: w.current_version, added: w.added ?? [], dropped: w.dropped ?? [] } : null;
    },
    async dismiss(digest) {
      await transport.call("policy.factory.dismiss", { digest });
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
    await this.source.dismiss(this.pending.digest);
    await this.refresh();
  }
}
