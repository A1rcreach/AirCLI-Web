import type { PermissionRecord, PluginManifest, PluginState } from "./model";

/** 一项决定：item 为 sandbox.forms / sandbox.popups / inspector / origin:<origin>。 */
export interface PermissionDecisionInput {
  item: string;
  decision: "approved" | "denied";
}

/**
 * 插件数据源：唯一实现是 createCtlPluginSource（plugin.list、plugin.permission.approve / deny）；测试用 plugins/testing 的替身。
 * 已知签名者由列表推出（已装插件的签名者），不另设接口。
 */
export interface PluginSource {
  list(): Promise<readonly PluginState[]>;
  decide(id: string, version: string, decisions: readonly PermissionDecisionInput[]): Promise<PluginState>;
}

export type { PermissionRecord, PluginManifest, PluginState };
