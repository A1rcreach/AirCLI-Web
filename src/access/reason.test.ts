import { describe, expect, it } from "vitest";
import { CATALOGS, type Locale, type MessageKey } from "../i18n/locale";
import { translate } from "../i18n/locale";
import { DENIAL_CODES, evaluate, isReasonCode } from "./model";
import { describeCause } from "./reason";
import { verdict } from "./testing";

describe("原因文案", () => {
  it("每个拒绝原因码在中英文里都有专属文案，且互不相同", () => {
    for (const locale of ["zh-CN", "en"] as Locale[]) {
      const texts = DENIAL_CODES.map((code) => CATALOGS[locale]["access.reason." + code as MessageKey]);
      expect(texts.every((s) => typeof s === "string" && s.length > 0)).toBe(true);
      expect(new Set(texts).size).toBe(DENIAL_CODES.length);
    }
  });

  it("非权限原因（未连接、只读模式）与权限原因分属不同种类，且永远先于权限原因", () => {
    const denied = verdict(false, "write", "none", "no-role");
    expect(evaluate(denied, { online: false, webReadOnly: true })).toEqual({ state: "unavailable", cause: { kind: "offline" } });
    expect(evaluate(denied, { online: true, webReadOnly: true })).toEqual({ state: "unavailable", cause: { kind: "read-only" } });
    expect(evaluate(denied, { online: true, webReadOnly: false })).toEqual({ state: "unavailable", cause: { kind: "policy", code: "no-role" } });
  });

  it("describeCause 对三种原因给出不同文案", () => {
    const t = (key: MessageKey, vars?: Record<string, string | number>) => translate("zh-CN", key, vars);
    const texts = [describeCause({ kind: "offline" }, t), describeCause({ kind: "read-only" }, t), describeCause({ kind: "policy", code: "no-role" }, t)];
    expect(new Set(texts).size).toBe(3);
  });

  it("不认识的原因码不当作已知原因码", () => {
    expect(isReasonCode("auto-renew")).toBe(false);
    expect(isReasonCode("no-role")).toBe(true);
  });
});
