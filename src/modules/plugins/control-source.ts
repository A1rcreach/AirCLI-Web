import type { ControlTransport } from "../../control";
import type { Decision, DisabledReason, OriginKind, PermissionRecord, PluginManifest, PluginState } from "./model";
import type { PermissionDecisionInput, PluginSource } from "./source";

/** plugin.* 的线上形状（research-plugin-permissions.md 第 6 节；补进权限设计稿第 9.1 节）。清单按原样下发。 */
interface WireRecord { item: string; kinds?: OriginKind[]; decision: Decision; decided_by?: string; decided_at?: string }
interface WirePlugin { manifest: PluginManifest; state: "enabled" | "disabled"; disabled_reason?: DisabledReason; records: WireRecord[]; pending?: PluginManifest; previous_version?: string }

const toRecord = (r: WireRecord): PermissionRecord => ({ item: r.item, kinds: r.kinds, decision: r.decision, decidedBy: r.decided_by, decidedAt: r.decided_at });
const toState = (p: WirePlugin): PluginState => ({ manifest: p.manifest, state: p.state, disabledReason: p.disabled_reason, records: p.records.map(toRecord), pending: p.pending, previousVersion: p.previous_version });

/** PluginSource 的唯一实现：plugin.list、plugin.permission.grant / deny。 */
export function createControlPluginSource(transport: ControlTransport): PluginSource {
  const list = async () => (await transport.call<{ plugins: WirePlugin[] }>("plugin.list")).result.plugins.map(toState);
  return {
    list,
    async decide(id: string, version: string, decisions: readonly PermissionDecisionInput[]) {
      const pick = (d: PermissionDecisionInput["decision"]) => decisions.filter((x) => x.decision === d).map((x) => x.item);
      const granted = pick("granted");
      const denied = pick("denied");
      // 先拒后批：全部待定项决定后后端启用该版本（grant 是最后一步）
      if (denied.length) await transport.call("plugin.permission.deny", { id, version, items: denied });
      if (granted.length) await transport.call("plugin.permission.grant", { id, version, items: granted });
      const next = (await list()).find((p) => p.manifest.id === id);
      if (!next) throw new Error("plugin " + id + " missing after decide");
      return next;
    },
  };
}
