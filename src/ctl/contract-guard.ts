import type { CtlTransport } from "./transport";

/**
 * 契约守卫的状态：
 * - checking：页面刚打开，正在 GET /api/contract；这时不发任何 op
 * - ok：CTL 说的契约和网页构建时编进来的一致
 * - mismatch：不一致。when = connect 是打开页面时就对不上（一个 op 都没发）；request 是用着用着被 CTL 以 409 "contract mismatch" 拒了（升级后还开着旧页面）
 * - unreachable：核对时没拿到应答（网络不通、CTL 不在）
 */
export type ContractState =
  | { kind: "checking" }
  | { kind: "ok" }
  | { kind: "mismatch"; ours: string; theirs: string | null; when: "connect" | "request" }
  | { kind: "unreachable"; error: unknown };

/** 前后端契约指纹的唯一判断点（modules.md 第 14.1 节的检查点 2、3）：状态可订阅，界面按状态整页提示。 */
export interface ContractGuard {
  /** 这个网页构建时编进来的指纹 */
  readonly ours: string;
  state(): ContractState;
  subscribe(listener: () => void): () => void;
  /** 核对一次（打开页面时；连不上时重试）；正在核对时不重复发 */
  check(): void;
}

export function createContractGuard(transport: CtlTransport): ContractGuard {
  const ours = transport.fingerprint;
  let state: ContractState = { kind: "checking" };
  let inflight = false;
  const listeners = new Set<() => void>();
  const set = (next: ContractState) => {
    state = next;
    listeners.forEach((l) => l());
  };
  const theirs = async (): Promise<string | null> => {
    try {
      return await transport.contract();
    } catch {
      return null;
    }
  };
  transport.onResponse(({ contractMismatch }) => {
    if (!contractMismatch || state.kind === "mismatch") return;
    set({ kind: "mismatch", ours, theirs: null, when: "request" });
    void theirs().then((fp) => {
      if (state.kind === "mismatch" && state.when === "request" && fp) set({ ...state, theirs: fp });
    });
  });
  return {
    ours,
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    check() {
      if (inflight || state.kind === "ok" || state.kind === "mismatch") return;
      inflight = true;
      if (state.kind !== "checking") set({ kind: "checking" });
      transport.contract().then(
        (fp) => set(fp === ours ? { kind: "ok" } : { kind: "mismatch", ours, theirs: fp, when: "connect" }),
        (error: unknown) => set({ kind: "unreachable", error }),
      ).finally(() => {
        inflight = false;
      });
    },
  };
}
