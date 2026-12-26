import { ops as OPS } from "../contract/catalog/ops";
import { evaluate, type Availability, type FactSource, type Need, type Snapshot, type Verdict, type ExplainNeed } from "./model";

export interface AccessState {
  snapshot: Snapshot | null;
  online: boolean;
  /** 首次快照失败时的错误；有快照后不再置位 */
  failed: boolean;
}

/** access.check 一次最多回答的条数（后端 api.AccessCheckMax） */
const CHECK_MAX = 200;

const key = (n: Need) => n.op + "\u0000" + (n.resource ?? "") + "\u0000" + (n.node ?? "") + "\u0000" + (n.params === undefined ? "" : JSON.stringify(n.params));

/**
 * 读取契约中导出的 node_local 单一真相源，彻底移除前端手写前缀黑名单。
 */
export function isNodeLocalOp(op: string): boolean {
  const entry = (OPS as Record<string, { node_local?: boolean } | undefined>)[op];
  return entry?.node_local === true;
}

/**
 * 权限事实的唯一缓存：当前节点作用域的一份能力快照 + 按修订号/节点失效的资源级裁决缓存。
 * 任一响应带来更高的 authz_revision 或到达临时授权 expiresAt 时自动重取快照。
 */
export class AccessStore {
  private state: AccessState = { snapshot: null, online: true, failed: false };
  private resourceVerdicts = new Map<string, Verdict>();
  private inflight = new Set<string>();
  private queued: Need[] = [];
  private listeners = new Set<() => void>();
  private refreshing: Promise<void> | null = null;
  private stopWatch: () => void;
  private expiryTimer: ReturnType<typeof setTimeout> | null = null;
  private node = "";
  private snapshotNode = "";
  private generation = 0;

  constructor(private readonly source: FactSource) {
    this.stopWatch = source.watch(({ revision, online }) => {
      if (online !== this.state.online) this.set({ ...this.state, online });
      if (revision !== null && this.state.snapshot && revision > this.state.snapshot.revision) void this.refresh();
    });
  }

  dispose() {
    this.clearExpiryTimer();
    this.stopWatch();
  }

  /**
   * 登出 / 会话失效：丢弃当前账号的权限快照与资源级裁决缓存，回到“尚未取到快照”的初始状态。
   * 递增代次，让在途的快照与裁决响应作废，不会把旧账号的结果写回来；下一个账号进入壳层时由 AccessProvider 重新取快照。
   */
  reset() {
    this.generation += 1;
    this.clearExpiryTimer();
    this.resourceVerdicts.clear();
    this.inflight.clear();
    this.queued = [];
    this.refreshing = null;
    this.node = "";
    this.snapshotNode = "";
    this.set({ snapshot: null, online: this.state.online, failed: false });
  }

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };

  getState = () => this.state;

  private set(next: AccessState) {
    this.state = next;
    this.listeners.forEach((l) => l());
  }

  private clearExpiryTimer() {
    if (this.expiryTimer !== null) {
      clearTimeout(this.expiryTimer);
      this.expiryTimer = null;
    }
  }

  private scheduleExpiry(snapshot: Snapshot) {
    this.clearExpiryTimer();
    if (!snapshot.expiresAt || snapshot.expiresAt <= 0) return;
    const delayMs = snapshot.expiresAt * 1000 - Date.now();
    const clamped = Math.max(0, Math.min(delayMs, 2_147_483_647));
    this.expiryTimer = setTimeout(() => {
      this.expiryTimer = null;
      void this.refresh();
    }, clamped);
  }

  setNode(node: string) {
    if (node === this.node) return;
    this.node = node;
    this.generation += 1;
    this.clearExpiryTimer();
    this.resourceVerdicts.clear();
    this.inflight.clear();
    this.queued = [];
    this.refreshing = null;
    this.set({ ...this.state });
    void this.refresh();
  }

  refresh(): Promise<void> {
    if (this.refreshing) return this.refreshing;
    const gen = this.generation;
    const capturedNode = this.node;
    const targetNode = capturedNode || undefined;
    const promise = this.source
      .snapshot(targetNode)
      .then((snapshot) => {
        if (gen !== this.generation) return;
        if (snapshot.revision !== this.state.snapshot?.revision) this.resourceVerdicts.clear();
        this.snapshotNode = capturedNode;
        this.scheduleExpiry(snapshot);
        this.set({ snapshot, online: true, failed: false });
      })
      .catch(() => {
        if (gen !== this.generation) return;
        this.set({ ...this.state, failed: this.state.snapshot === null });
      })
      .finally(() => {
        if (this.refreshing === promise) this.refreshing = null;
      });
    this.refreshing = promise;
    return promise;
  }

  availability(need: Need): Availability {
    const { snapshot, online } = this.state;
    if (!snapshot) return { state: "pending" };
    // 切换节点后，在新节点快照返回前，所有节点本地操作一律 pending，绝不复用旧节点缓存裁决。
    if (this.snapshotNode !== this.node && isNodeLocalOp(need.op)) {
      return { state: "pending" };
    }
    // 无资源需求且节点匹配当前快照作用域时，直接 O(1) 命中已按 node 刷新的能力快照。
    if (need.resource === undefined && (!need.node || need.node === this.node || !isNodeLocalOp(need.op))) {
      const verdict = snapshot.ops.get(need.op);
      if (!verdict) {
        return evaluate(
          { allow: false, reasonCode: "unknown-op", effect: "read", confirm: "none" },
          { online, webReadOnly: snapshot.webReadOnly },
        );
      }
      return evaluate(verdict, { online, webReadOnly: snapshot.webReadOnly });
    }
    const scoped = this.scoped(need);
    const verdict = this.resourceVerdict(scoped);
    return evaluate(verdict, { online, webReadOnly: snapshot.webReadOnly });
  }

  private scoped(need: Need): Need {
    if (need.node || !this.node || !isNodeLocalOp(need.op)) return need;
    return { ...need, node: this.node };
  }

  private resourceVerdict(need: Need): Verdict | undefined {
    const k = key(need);
    const hit = this.resourceVerdicts.get(k);
    if (hit || this.inflight.has(k)) return hit;
    this.inflight.add(k);
    if (this.queued.push(need) === 1) queueMicrotask(() => this.flushChecks());
    return undefined;
  }

  private flushChecks() {
    const needs = this.queued.splice(0);
    const gen = this.generation;
    for (let i = 0; i < needs.length; i += CHECK_MAX) {
      const chunk = needs.slice(i, i + CHECK_MAX);
      void this.source
        .check(chunk)
        .then(({ verdicts }) => {
          if (gen !== this.generation) return;
          chunk.forEach((n, j) => {
            const v = verdicts[j];
            if (v) this.resourceVerdicts.set(key(n), v);
          });
          this.set({ ...this.state });
        })
        .catch(() => undefined)
        .finally(() => chunk.forEach((n) => this.inflight.delete(key(n))));
    }
  }

  /** 传输层用它给写请求加确认头：档位来自快照里该 op 的 Spec.Confirm */
  confirmTier(op: string): Verdict["confirm"] {
    return this.state.snapshot?.ops.get(op)?.confirm ?? "none";
  }

  explain(need: ExplainNeed) {
    return this.source.explain(this.scoped(need));
  }
}

export function createAccessStore(source: FactSource): AccessStore {
  return new AccessStore(source);
}
