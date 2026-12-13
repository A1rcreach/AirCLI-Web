import { Users } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const identityModule: ModuleManifest = {
  id: "identity",
  path: "/identity",
  titleKey: "module.identity",
  descriptionKey: "module.identity.desc",
  icon: Users,
  group: "security",
  readPermission: "identity.account.list",
  sections: [
    { title: { "zh-CN": "账号", en: "Accounts" }, items: [{ "zh-CN": "账号、绑定的本机 uid、角色（多个，取并集）", en: "Accounts, bound uids, roles (union)" }, { "zh-CN": "TOTP 状态与锁定状态", en: "TOTP and lockout state" }] },
    { title: { "zh-CN": "角色", en: "Roles" }, items: [{ "zh-CN": "admin（锁死）、User 默认角色（版本、重置、回滚）、自定义角色", en: "admin (locked), default User (versions, reset, rollback), custom" }, { "zh-CN": "权限矩阵与修改前差异预览", en: "Permission matrix and diff preview" }] },
    { title: { "zh-CN": "OIDC", en: "OIDC" }, items: [{ "zh-CN": "客户端、签名密钥（EdDSA / ES256 / RS256）", en: "Clients, signing keys (EdDSA / ES256 / RS256)" }, { "zh-CN": "轮换宽限期设置", en: "Rotation grace period" }] },
  ],
};
