import { describe, expect, it } from "vitest";
import { decide, effectivePermissions, type Session } from "./model";

const session: Session = {
  account: "a",
  connected: true,
  webReadOnly: false,
  roles: [
    { id: "member", name: "User", kind: "default", locked: false, permissions: ["service.list"] },
    { id: "ops", name: "运维", kind: "custom", locked: false, permissions: ["service.restart"] },
  ],
};

describe("decide", () => {
  it("多角色取并集，并记录由谁授予", () => {
    expect(decide(session, { permission: "service.restart", write: true })).toEqual({ allowed: true, grantedBy: ["运维"] });
  });
  it("缺权限时给出原因与当前角色", () => {
    expect(decide(session, { permission: "policy.role.edit", write: true })).toEqual({ allowed: false, reason: { kind: "missing-permission", permission: "policy.role.edit", roles: ["User", "运维"] } });
  });
  it("只读模式只拦写操作", () => {
    const ro = { ...session, webReadOnly: true };
    expect(decide(ro, { permission: "service.restart", write: true })).toEqual({ allowed: false, reason: { kind: "read-only" } });
    expect(decide(ro, { permission: "service.list", write: false }).allowed).toBe(true);
  });
  it("锁定对象（admin 角色）即使是 admin 也不能改", () => {
    const admin: Session = { ...session, roles: [{ id: "admin", name: "admin", kind: "admin", locked: true, permissions: [] }] };
    expect(decide(admin, { permission: "policy.role.edit", write: true, targetLocked: true })).toEqual({ allowed: false, reason: { kind: "locked" } });
    expect(decide(admin, { permission: "anything", write: true }).allowed).toBe(true);
    expect(effectivePermissions(admin.roles).has("*")).toBe(true);
  });
});
