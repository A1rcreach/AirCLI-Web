import type { CtlTransport } from "../ctl";
import { isReasonCode, type Explanation, type FactSource, type Need, type Snapshot, type Verdict } from "./model";

interface WireVerdict { allow: boolean; reason_code?: string; effect: "read" | "write"; confirm: "none" | "click" | "hold" }

const toVerdict = (w: WireVerdict): Verdict => ({ allow: w.allow, reasonCode: !w.allow && isReasonCode(w.reason_code) ? w.reason_code : null, effect: w.effect, confirm: w.confirm });

/** FactSource 的唯一实现：policy.capabilities / policy.check / policy.explain（契约见设计稿“后端小批次”）。 */
export function createCtlFactSource(transport: CtlTransport): FactSource {
  return {
    async snapshot(): Promise<Snapshot> {
      const { result } = await transport.call<{ authz_revision: number; subject: { account: string; roles: string[] }; web_read_only: boolean; ops: Record<string, WireVerdict> }>("policy.capabilities");
      return {
        revision: result.authz_revision,
        account: result.subject.account,
        roles: result.subject.roles,
        webReadOnly: result.web_read_only,
        ops: new Map(Object.entries(result.ops).map(([op, v]) => [op, toVerdict(v)])),
      };
    },
    async check(needs: readonly Need[]) {
      const { result } = await transport.call<{ authz_revision: number; results: WireVerdict[] }>("policy.check", { items: needs.map((n) => ({ op: n.op, resource: n.resource ?? "" })) });
      return { revision: result.authz_revision, verdicts: result.results.map(toVerdict) };
    },
    async explain(need: Need): Promise<Explanation> {
      const { result } = await transport.call<{ allow: boolean; rule: string; reason: string; reason_code: string; roles?: string[] }>("policy.explain", { op: need.op, resource: need.resource ?? "" });
      return { allow: result.allow, rule: result.rule, reason: result.reason, reasonCode: result.reason_code, roles: result.roles ?? [] };
    },
    watch(listener) {
      return transport.onResponse(({ authzRevision, online }) => listener({ revision: authzRevision, online }));
    },
  };
}
