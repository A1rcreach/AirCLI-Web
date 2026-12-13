import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, diffPermissions, effectivePermissions, sandboxAttribute, validateManifest, isHighRisk } from "./permissions";
import type { GlobalAllow, PluginManifest } from "./model";

const ALL: GlobalAllow = { forms: true, popups: true, externalOrigins: true, inspector: true };
const v1: PluginManifest = {
  id: "status", version: "1.0.0", name: "Status", signer: "ed25519:ab12",
  permissions: { "sandbox.forms": { reason: "提交反馈" }, origins: [{ origin: "https://status.example.com", kinds: ["connect"], reason: "读状态" }] },
};
const v2: PluginManifest = {
  ...v1, version: "2.0.0",
  permissions: { "sandbox.popups": { reason: "打开详情" }, origins: [{ origin: "https://status.example.com", kinds: ["connect", "frame"], reason: "读状态并嵌入图表" }] },
};
const approvedV1 = [
  { item: "sandbox.forms", decision: "approved" as const },
  { item: "origin:https://status.example.com", kinds: ["connect" as const], decision: "approved" as const },
];

describe("插件权限", () => {
  it("升级只要求决定新增项：新权限与已批准 origin 多出的用途；不再声明的列为将收回", () => {
    const d = diffPermissions(v1, approvedV1, v2);
    expect(d.added.map((e) => [e.item.kind, e.addedKinds])).toEqual([["sandbox.popups", undefined], ["origin", ["frame"]]]);
    expect(d.revoked.map((e) => e.item.kind)).toEqual(["sandbox.forms"]);
    expect(d.unchanged).toEqual([]);
  });
  it("首装全部是新增；拒绝过的不变项仍是拒绝", () => {
    expect(diffPermissions(undefined, [], v1).added).toHaveLength(2);
    const d = diffPermissions(v1, [{ item: "sandbox.forms", decision: "denied" }, ...approvedV1.slice(1, 2)], { ...v1, version: "1.0.1" });
    expect(d.unchanged.map((e) => e.decision)).toEqual(["denied", "approved"]);
  });
  it("有效权限 = 已批准 ∩ 全局允许 ∩ 当前声明，生成 sandbox 与 CSP", () => {
    const e = effectivePermissions(v1, approvedV1, ALL);
    expect(sandboxAttribute(e)).toBe("allow-scripts allow-forms");
    const csp = contentSecurityPolicy(e);
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("connect-src https://status.example.com");
    expect(csp).toContain("form-action https://status.example.com");
    expect(csp).toContain("frame-src 'none'");
    const blocked = effectivePermissions(v1, approvedV1, { ...ALL, forms: false, externalOrigins: false });
    expect(sandboxAttribute(blocked)).toBe("allow-scripts");
    expect(contentSecurityPolicy(blocked)).toContain("connect-src 'none'");
    expect(sandboxAttribute(effectivePermissions(v1, [], ALL))).not.toMatch(/same-origin|top-navigation/);
  });
  it("清单校验与风险等级", () => {
    expect(validateManifest({ ...v1, permissions: { origins: [{ origin: "https://*.example.com", kinds: ["connect"], reason: "" }] } })).toHaveLength(2);
    expect(validateManifest(v1)).toEqual([]);
    expect(isHighRisk({ kind: "sandbox.popups", reason: "" })).toBe(true);
    expect(isHighRisk({ kind: "origin", origin: "https://a.b", kinds: ["media"], reason: "" })).toBe(false);
  });
});
