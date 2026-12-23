import type { ControlTransport } from "../control";
import type { AccessCheckResult, AccessExplainResult, CapabilitiesResult, Verdict as ContractVerdict } from "../contract/contract";
import { isReasonCode, type Explanation, type ExplainNeed, type FactSource, type Need, type Snapshot, type Verdict } from "./model";

const toVerdict = (w: ContractVerdict): Verdict => ({ allow: w.allow, reasonCode: !w.allow && isReasonCode(w.reason_code) ? w.reason_code : null, effect: w.effect, confirm: w.confirm });

/** FactSource 的唯一实现：access.capabilities / access.check / access.explain。 */
export function createControlFactSource(transport: ControlTransport): FactSource {
  return {
    async snapshot(node?: string): Promise<Snapshot> {
      const { result } = await transport.call<CapabilitiesResult>("access.capabilities", node ? { node_id: node } : {});
      const expiresAt = result.authz_expires_at;
      return {
        revision: result.authz_revision,
        ...(expiresAt && expiresAt > 0 ? { expiresAt } : {}),
        account: result.caller.account,
        roles: result.caller.roles,
        webReadOnly: result.web_read_only,
        ops: new Map(Object.entries(result.ops).map(([op, v]) => [op, toVerdict(v)])),
      };
    },
    async check(needs: readonly Need[]) {
      const { result } = await transport.call<AccessCheckResult>("access.check", {
        items: needs.map((n) => ({ op: n.op, resource: n.resource ?? "", ...(n.node ? { node_id: n.node } : {}), ...(n.params !== undefined ? { params: n.params } : {}) })),
      });
      return { revision: result.authz_revision, verdicts: result.results.map(toVerdict) };
    },
    async explain(need: ExplainNeed): Promise<Explanation> {
      const { result } = await transport.call<AccessExplainResult>("access.explain", {
        account: need.account ?? "",
        op: need.op,
        resource: need.resource ?? "",
        ...(need.node ? { node_id: need.node } : {}),
        ...(need.params !== undefined ? { params: need.params } : {}),
      });
      const d = result.decision;
      return { allow: d.allow, rule: d.rule, reasonCode: d.reason_code, roles: d.roles ?? [], fields: d.fields, trace: result.trace ?? [] };
    },
    watch(listener) {
      return transport.onResponse(({ authzRevision, online }) => listener({ revision: authzRevision, online }));
    },
  };
}
