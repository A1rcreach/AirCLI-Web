import type { PluginState } from "./model";
import { declaredItems, diffPermissions, itemKey } from "./permissions";
import type { PluginSource } from "./source";

/** 演示与测试用的内存数据源：一个已启用、有待批准新版本的插件，一个被规则停用的插件。 */
export function createFakePluginSource(): PluginSource {
  let plugins: PluginState[] = [
    {
      manifest: { id: "status-board", name: "Status Board", version: "1.4.0", signer: "ed25519:7f3a…c21d", permissions: { "sandbox.forms": { reason: "提交故障反馈表单" }, origins: [{ origin: "https://status.example.com", kinds: ["connect"], reason: "读取外部状态页的 JSON" }] } },
      state: "enabled",
      records: [
        { item: "sandbox.forms", decision: "approved", decidedBy: "zhu", decidedAt: "2026-12-10T09:12:00Z" },
        { item: "origin:https://status.example.com", kinds: ["connect"], decision: "approved", decidedBy: "zhu", decidedAt: "2026-12-10T09:12:00Z" },
      ],
      pending: { id: "status-board", name: "Status Board", version: "2.0.0", signer: "ed25519:7f3a…c21d", permissions: { "sandbox.popups": { reason: "在新标签页打开事故详情" }, inspector: { reason: "在详情面板显示选中服务的外部状态" }, origins: [{ origin: "https://status.example.com", kinds: ["connect", "frame"], reason: "读取状态并嵌入状态图表" }, { origin: "https://cdn.example.com", kinds: ["media"], reason: "加载状态图标" }] } },
      previousVersion: "1.3.2",
    },
    {
      manifest: { id: "runbook", name: "Runbook", version: "0.9.1", signer: "ed25519:19be…0a77", permissions: {} },
      state: "disabled",
      disabledReason: "rule",
      records: [],
    },
  ];
  return {
    list: () => Promise.resolve(plugins),
    knownSigners: () => Promise.resolve(["ed25519:7f3a…c21d", "ed25519:19be…0a77"]),
    decide: (id, version, decisions) => {
      const p = plugins.find((x) => x.manifest.id === id);
      const next = p?.pending?.version === version ? p.pending : undefined;
      if (!p || !next) return Promise.reject(new Error("没有这个待批准版本"));
      const diff = diffPermissions(p.manifest, p.records, next);
      const decided = new Map(decisions.map((d) => [d.item, d.decision]));
      const keep = p.records.filter((r) => declaredItems(next).some((i) => itemKey(i) === r.item));
      const records = [
        ...keep.filter((r) => !decided.has(r.item)).map((r) => {
          const item = declaredItems(next).find((i) => itemKey(i) === r.item);
          return item?.kind === "origin" && r.kinds ? { ...r, kinds: r.kinds.filter((k) => item.kinds.includes(k)) } : r;
        }),
        ...diff.added.map((e) => {
          const key = itemKey(e.item);
          return { item: key, kinds: e.item.kind === "origin" ? e.item.kinds : undefined, decision: decided.get(key) ?? "pending", decidedBy: "zhu", decidedAt: new Date().toISOString() } as const;
        }),
      ];
      const updated: PluginState = { ...p, manifest: next, records, pending: undefined, previousVersion: p.manifest.version };
      plugins = plugins.map((x) => (x === p ? updated : x));
      return Promise.resolve(updated);
    },
  };
}
