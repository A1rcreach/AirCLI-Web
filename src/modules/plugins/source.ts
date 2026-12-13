import type { PermissionRecord, PluginManifest, PluginState } from "./model";

/** 一项决定：item 为 sandbox.forms / sandbox.popups / inspector / origin:<origin>。 */
export interface PermissionDecisionInput {
  item: string;
  decision: "approved" | "denied";
}

/**
 * 插件数据源：唯一的接缝。CTL 实现调用 plugin.list / show / install（dry_run）/ permission.approve / deny / revoke / disable / enable；
 * 后端插件模块落地前，页面与测试注入 createFakePluginSource()。
 */
export interface PluginSource {
  list(): Promise<readonly PluginState[]>;
  /** 新签名者：首装时绑定，之后的版本必须同一签名者 */
  knownSigners(): Promise<readonly string[]>;
  decide(id: string, version: string, decisions: readonly PermissionDecisionInput[]): Promise<PluginState>;
}

export type { PermissionRecord, PluginManifest, PluginState };
