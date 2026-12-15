import type { ConfirmTier, ControlTransport } from "../control";
import type { BackendText } from "../i18n/backend-text";
import { isReasonCode, type Explanation, type ExplainNeed, type FactSource, type Need, type Snapshot, type Verdict } from "./model";

interface WireVerdict { allow: boolean; reason_code?: string; effect: "read" | "write" | "self_service"; confirm: ConfirmTier }

const toVerdict = (w: WireVerdict): Verdict => ({ allow: w.allow, reasonCode: !w.allow && isReasonCode(w.reason_code) ? w.reason_code : null, effect: w.effect, confirm: w.confirm });

/** FactSource 的唯一实现：access.capabilities / access.check / access.explain。 */
export function createControlFactSource(transport: ControlTransport): FactSource {
  return {
    async snapshot(): Promise<Snapshot> {
      const { result } = await transport.call<{ authz_revision: number; subject: { account: string; roles: string[] }; web_read_only: boolean; ops: Record<string, WireVerdict> }>("access.capabilities");
      return {
        revision: result.authz_revision,
        account: result.subject.account,
        roles: result.subject.roles,
        webReadOnly: result.web_read_only,
        ops: new Map(Object.entries(result.ops).map(([op, v]) => [op, toVerdict(v)])),
      };
    },
    async check(needs: readonly Need[]) {
      const { result } = await transport.call<{ authz_revision: number; results: WireVerdict[] }>("access.check", { items: needs.map((n) => ({ op: n.op, resource: n.resource ?? "" })) });
      return { revision: result.authz_revision, verdicts: result.results.map(toVerdict) };
    },
    async explain(need: ExplainNeed): Promise<Explanation> {
      // 契约：AccessExplainResult {subject, op, resource, decision: AccessDecision, trace: Text[]}
      const { result } = await transport.call<{ decision: { allow: boolean; rule: string; reason_code: string; detail: string; roles?: string[] | null }; trace?: BackendText[] | null }>("access.explain", { subject: need.subject ?? "", op: need.op, resource: need.resource ?? "" });
      const d = result.decision;
      return { allow: d.allow, rule: d.rule, reasonCode: d.reason_code, detail: d.detail, roles: d.roles ?? [], trace: result.trace ?? [] };
    },
    watch(listener) {
      return transport.onResponse(({ authzRevision, online }) => listener({ revision: authzRevision, online }));
    },
  };
}
