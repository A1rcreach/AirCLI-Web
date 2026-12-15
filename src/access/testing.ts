import type { Explanation, FactSource, Need, Snapshot, Verdict } from "./model";

/** 测试替身：只给测试与截图夹具用，运行时代码不得引用（架构测试检查）。 */
export function verdict(allow: boolean, effect: Verdict["effect"] = "read", confirm: Verdict["confirm"] = "none", reasonCode: Verdict["reasonCode"] = allow ? null : "no-role"): Verdict {
  return { allow, effect, confirm, reasonCode };
}

export function createTestFactSource(init: Partial<Omit<Snapshot, "ops">> & { ops?: Record<string, Verdict> } = {}) {
  const listeners = new Set<(meta: { revision: number | null; online: boolean }) => void>();
  let snap: Snapshot = { revision: init.revision ?? 1, account: init.account ?? "zhu", roles: init.roles ?? ["member"], webReadOnly: init.webReadOnly ?? false, ops: new Map(Object.entries(init.ops ?? {})) };
  const source: FactSource & { emit(meta: { revision: number | null; online: boolean }): void; replace(next: Partial<Snapshot>): void; checks: Need[][] } = {
    checks: [],
    snapshot: async () => snap,
    check: async (needs) => {
      source.checks.push([...needs]);
      return { revision: snap.revision, verdicts: needs.map((n) => snap.ops.get(n.op + "@" + (n.resource ?? "")) ?? snap.ops.get(n.op) ?? verdict(false, "read", "none", "unknown-op")) };
    },
    explain: async (n): Promise<Explanation> => ({ allow: false, rule: "", reasonCode: "no-role", detail: "explained " + n.op, roles: snap.roles, trace: [] }),
    watch: (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    emit: (meta) => listeners.forEach((l) => l(meta)),
    replace: (next) => (snap = { ...snap, ...next }),
  };
  return source;
}
