import type { Health, OverviewSource } from "./source";

export function createTestOverviewSource(health: Health = { operations: 1280, failed: 3, unfinished: 0, auditRecords: 1280, auditChain: "ok" }): OverviewSource {
  return { health: async () => health };
}
