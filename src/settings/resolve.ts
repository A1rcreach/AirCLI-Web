import type { SettingDesc, SettingPolicy, SettingValue } from "./catalog";

export type SettingOrigin = "policy" | "floor" | "user" | "system" | "default";

export interface Resolved {
  value: SettingValue;
  origin: SettingOrigin;
  /** 被管理员锁定：控件不可改 */
  locked: boolean;
  /** 管理员下限（只有 int 且可设下限的项） */
  floor?: number;
  /** 用户存的值低于下限、当前按下限生效 */
  raisedFrom?: number;
}

/**
 * 取值顺序（纯函数）：user 项为管理员策略（锁定值，或下限）> 用户值 > 默认值；system 项为系统值 > 默认值。
 * 用户值低于下限时按下限生效，但不改写用户存的值（取消下限后恢复）。
 */
export function resolveSetting(desc: SettingDesc, input: { user?: SettingValue; system?: SettingValue; policy?: SettingPolicy }): Resolved {
  if (desc.scope === "system") {
    return input.system !== undefined ? { value: input.system, origin: "system", locked: false } : { value: desc.default, origin: "default", locked: false };
  }
  const policy = input.policy;
  if (policy?.lock !== undefined && desc.lockable) return { value: policy.lock, origin: "policy", locked: true };
  const floor = desc.floor && typeof policy?.floor === "number" ? policy.floor : undefined;
  const base: Resolved = input.user !== undefined ? { value: input.user, origin: "user", locked: false } : { value: desc.default, origin: "default", locked: false };
  if (floor !== undefined && typeof base.value === "number" && base.value < floor) {
    return { value: floor, origin: "floor", locked: false, floor, raisedFrom: base.value };
  }
  return floor !== undefined ? { ...base, floor } : base;
}

/** 前端的范围检查只为即时提示，最终以服务端为准。返回 undefined 表示合法。 */
export function validateSetting(desc: SettingDesc, value: SettingValue, policy?: SettingPolicy): "type" | "range" | "floor" | "locked" | undefined {
  if (desc.scope === "user" && desc.lockable && policy?.lock !== undefined) return "locked";
  switch (desc.kind) {
    case "bool":
      return typeof value === "boolean" ? undefined : "type";
    case "int": {
      if (typeof value !== "number" || !Number.isInteger(value)) return "type";
      if ((desc.min !== undefined && value < desc.min) || (desc.max !== undefined && value > desc.max)) return "range";
      if (desc.step && desc.min !== undefined && (value - desc.min) % desc.step !== 0) return "range";
      if (desc.floor && typeof policy?.floor === "number" && value < policy.floor) return "floor";
      return undefined;
    }
    case "enum":
      return typeof value === "string" && (desc.values ?? []).includes(value) ? undefined : "range";
    case "list":
      if (!Array.isArray(value)) return "type";
      if (desc.maxItems !== undefined && value.length > desc.maxItems) return "range";
      if (desc.pattern) {
        const whole = new RegExp("^(?:" + desc.pattern + ")$");
        if (!value.every((v) => whole.test(v))) return "range";
      }
      return value.every((v) => !desc.values || desc.values.includes(v)) ? undefined : "range";
  }
}
