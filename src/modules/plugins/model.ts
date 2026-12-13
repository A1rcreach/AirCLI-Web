/** 插件清单与权限决定的前端类型（后端 plugin.* 的数据形状，platform.md 第 3 节、总计划 §5.6.4）。 */
export type OriginKind = "connect" | "frame" | "media";

export interface OriginGrant {
  origin: string;
  kinds: readonly OriginKind[];
  reason: string;
}

export interface PluginManifest {
  id: string;
  version: string;
  name: string;
  /** 签名者公钥指纹 */
  signer: string;
  permissions: {
    "sandbox.forms"?: { reason: string };
    "sandbox.popups"?: { reason: string };
    inspector?: { reason: string };
    origins?: readonly OriginGrant[];
  };
}

/** 一项权限：sandbox.forms、sandbox.popups、inspector，或一个 origin（带用途）。 */
export type PermissionItem =
  | { kind: "sandbox.forms" | "sandbox.popups" | "inspector"; reason: string }
  | { kind: "origin"; origin: string; kinds: readonly OriginKind[]; reason: string };

export type Decision = "pending" | "approved" | "denied";

/** plugin_permissions 一行：item 为 sandbox.forms / sandbox.popups / inspector / origin:<origin>。 */
export interface PermissionRecord {
  item: string;
  kinds?: readonly OriginKind[];
  decision: Decision;
  decidedBy?: string;
  decidedAt?: string;
}

/** 四个 Public 的 system 项：plugin.allow_forms / allow_popups / allow_external_origins / allow_inspector。 */
export interface GlobalAllow {
  forms: boolean;
  popups: boolean;
  externalOrigins: boolean;
  inspector: boolean;
}

export type DisabledReason = "admin" | "rule" | "integrity" | "pending-first-install";

export interface PluginState {
  manifest: PluginManifest;
  state: "enabled" | "disabled";
  disabledReason?: DisabledReason;
  records: readonly PermissionRecord[];
  pending?: PluginManifest;
  previousVersion?: string;
}

export interface EffectivePermissions {
  forms: boolean;
  popups: boolean;
  inspector: boolean;
  origins: readonly { origin: string; kinds: readonly OriginKind[] }[];
}
