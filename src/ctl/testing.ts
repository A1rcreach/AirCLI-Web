import type { ContractGuard, ContractState } from "./contract-guard";

/** 契约守卫的测试替身：默认已核对一致；set 可切到任意状态，checks 记下核对次数 */
export function createTestContractGuard(initial: ContractState = { kind: "ok" }, ours = "a".repeat(64)) {
  let state = initial;
  const listeners = new Set<() => void>();
  const guard = {
    ours,
    checks: 0,
    state: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    check() {
      guard.checks += 1;
    },
    set(next: ContractState) {
      state = next;
      listeners.forEach((l) => l());
    },
  };
  return guard satisfies ContractGuard;
}
