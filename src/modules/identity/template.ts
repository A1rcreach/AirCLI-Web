import type { ControlTransport } from "../../control";

/**
 * 预置角色 member 有新预置模板的待处理提示（access.template.show，state = pending）；两处显示（通知中心、角色页横幅）共用这一份状态。
 * added / dropped 是重置到新模板会加入、去掉的操作。
 */
export interface TemplatePending {
  role: string;
  /** 新模板的摘要 */
  digest: string;
  /** 发现提示时 member 生效的版本，与现在生效的版本 */
  version: number;
  currentVersion: number;
  added: readonly string[];
  dropped: readonly string[];
}

export interface TemplateSource {
  show(): Promise<TemplatePending | null>;
  dismiss(digest: string): Promise<void>;
}

interface Wire { digest: string; version: number; current_version: number; added: string[] | null; dropped: string[] | null; state: "pending" | "dismissed" | "adopted"; decided_by?: string; decided_at?: number }

/** 带预置模板的角色：只有 member 有（后端的模板提示只针对它）。 */
const TEMPLATE_ROLE = "member";

/** 唯一实现：access.template.show / access.template.dismiss（后端 044f1de）。只提示，从不自动应用；采纳是 access.role.reset。 */
export function createControlTemplateSource(transport: ControlTransport): TemplateSource {
  return {
    async show() {
      const { result: w } = await transport.call<Wire>("access.template.show");
      return w.state === "pending" ? { role: TEMPLATE_ROLE, digest: w.digest, version: w.version, currentVersion: w.current_version, added: w.added ?? [], dropped: w.dropped ?? [] } : null;
    },
    async dismiss(digest) {
      await transport.call("access.template.dismiss", { digest });
    },
  };
}

/** 共享状态：一份 pending，订阅者同步刷新。v1 无推送：进入、焦点、授权修订号变化、自己的操作之后刷新。 */
export class TemplateNoticeStore {
  private pending: TemplatePending | null = null;
  private listeners = new Set<() => void>();
  constructor(private readonly source: TemplateSource) {}
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };
  get = () => this.pending;
  private set(p: TemplatePending | null) {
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
