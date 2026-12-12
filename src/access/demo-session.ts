import type { Session } from "./model";

/** 第一阶段还没接 CTL 服务，用演示会话。接入后由 /api/session 提供，结构不变。 */
export const DEMO_SESSION: Session = {
  account: "zhu",
  connected: true,
  webReadOnly: false,
  roles: [
    { id: "member", name: "User", kind: "default", locked: false, version: "member@v3", permissions: ["service.read", "gateway.read", "audit.read", "service.restart"] },
    { id: "ops", name: "运维", kind: "custom", locked: false, permissions: ["service.read", "service.restart", "certificate.read"] },
  ],
};
