import { evaluate, type Availability, type FactSource, type Need, type Snapshot, type Verdict, type ExplainNeed } from "./model";

export interface AccessState {
  snapshot: Snapshot | null;
  online: boolean;
  /** 首次快照失败时的错误；有快照后不再置位 */
  failed: boolean;
}

/** policy.check 一次最多回答的条数（后端 api.PolicyCheckMax） */
const CHECK_MAX = 200;

const key = (n: Need) => n.op + "\u0000" + (n.resource ?? "");

/**
 * 权限事实的唯一缓存：一份快照 + 按修订号失效的资源级裁决缓存。
 * 任一响应带来更高的 authz_revision 时整体重取快照；v1 接受显示滞后，不做推送。
 */
export class AccessStore {
  private state: AccessState = { snapshot: null, online: true, failed: false };
  private resourceVerdicts = new Map<string, Verdict>();
  private inflight = new Set<string>();
  private queued: Need[] = [];
  private listeners = new Set<() => void>();
  private refreshing: Promise<void> | null = null;
  private stopWatch: () => void;

  constructor(private readonly source: FactSource) {
    this.stopWatch = source.watch(({ revision, online }) => {
      if (online !== this.state.online) this.set({ ...this.state, online });
      if (revision !== null && this.state.snapshot && revision > this.state.snapshot.revision) void this.refresh();
    });
  }

  dispose() {
    this.stopWatch();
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

  refresh(): Promise<void> {
    this.refreshing ??= this.source
      .snapshot()
      .then((snapshot) => {
        if (snapshot.revision !== this.state.snapshot?.revision) this.resourceVerdicts.clear();
        this.set({ snapshot, online: true, failed: false });
      })
      .catch(() => this.set({ ...this.state, failed: this.state.snapshot === null }))
      .finally(() => (this.refreshing = null));
    return this.refreshing;
  }

  availability(need: Need): Availability {
    const { snapshot, online } = this.state;
    if (!snapshot) return { state: "pending" };
    const verdict = need.resource === undefined ? snapshot.ops.get(need.op) : this.resourceVerdict(need);
    if (need.resource === undefined && !verdict) return evaluate({ allow: false, reasonCode: "unknown-op", effect: "read", confirm: "none" }, { online, webReadOnly: snapshot.webReadOnly });
    return evaluate(verdict, { online, webReadOnly: snapshot.webReadOnly });
  }

  private resourceVerdict(need: Need): Verdict | undefined {
    const k = key(need);
    const hit = this.resourceVerdicts.get(k);
    if (hit || this.inflight.has(k)) return hit;
    this.inflight.add(k);
    // 同一轮渲染里要的资源级裁决合成一次（或几次，每次至多 200 条）policy.check
    if (this.queued.push(need) === 1) queueMicrotask(() => this.flushChecks());
    return undefined;
  }

  private flushChecks() {
    const needs = this.queued.splice(0);
    for (let i = 0; i < needs.length; i += CHECK_MAX) {
      const chunk = needs.slice(i, i + CHECK_MAX);
      void this.source
        .check(chunk)
        .then(({ verdicts }) => {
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
    return this.source.explain(need);
  }
}

export function createAccessStore(source: FactSource): AccessStore {
  return new AccessStore(source);
}
