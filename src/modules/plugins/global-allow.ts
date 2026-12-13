import { useSettingValue } from "../../settings";
import type { GlobalAllow } from "./model";

/** 四个 Public 的 system 项（所有账号可读），用来算有效权限并说明受限原因。 */
export function useGlobalAllow(): GlobalAllow {
  return {
    forms: useSettingValue("plugin.allow_forms", true),
    popups: useSettingValue("plugin.allow_popups", true),
    externalOrigins: useSettingValue("plugin.allow_external_origins", true),
    inspector: useSettingValue("plugin.allow_inspector", true),
  };
}

export const GLOBAL_KEY = { "sandbox.forms": "plugin.allow_forms", "sandbox.popups": "plugin.allow_popups", inspector: "plugin.allow_inspector", origin: "plugin.allow_external_origins" } as const;
