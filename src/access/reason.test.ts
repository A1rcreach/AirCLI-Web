import { describe, expect, it } from "vitest";
import { translate, type MessageKey } from "../i18n/locale";
import { renderBackendText } from "../i18n/backend-text";
import type { ReasonCode } from "../contract/contract";
import { evaluate, isReasonCode } from "./model";
import { describeCause } from "./reason";
import { verdict } from "./testing";

const i18n = {
  t: (key: MessageKey, vars?: Record<string, string | number>) => translate("zh-CN", key, vars),
  text: (text: { key: string; args?: Record<string, string> }) => renderBackendText("zh-CN", text),
};

describe("原因文案", () => {
  it("拒绝原因的文本来自契约 messages 的 reason.<码>，中英文各自渲染", () => {
    const codes: ReasonCode[] = ["internal-only", "admin-required", "out-of-scope", "service-info-unavailable", "policy-unavailable", "account-deleted", "no-role"];
    for (const code of codes) {
      const zh = describeCause({ kind: "policy", code }, i18n);
      const en = renderBackendText("en", { key: "reason." + code });
      expect(zh).not.toBe("reason." + code);
      expect(en).not.toBe(zh);
    }
    expect(describeCause({ kind: "policy", code: "internal-only" }, i18n)).toBe("控制服务自己的内部请求，永远不对账号开放");
  });

  it("非权限原因（未连接、只读模式）与权限原因分属不同种类，且永远先于权限原因", () => {
    const denied = verdict(false, "write", "none", "no-role");
    expect(evaluate(denied, { online: false, webReadOnly: true })).toEqual({ state: "unavailable", cause: { kind: "offline" } });
    expect(evaluate(denied, { online: true, webReadOnly: true })).toEqual({ state: "unavailable", cause: { kind: "read-only" } });
    expect(evaluate(denied, { online: true, webReadOnly: false })).toEqual({ state: "unavailable", cause: { kind: "policy", code: "no-role" } });
  });

  it("describeCause 对三种原因给出不同文案；没有原因码时按 no-rule", () => {
    const texts = [describeCause({ kind: "offline" }, i18n), describeCause({ kind: "read-only" }, i18n), describeCause({ kind: "policy", code: "no-role" }, i18n)];
    expect(new Set(texts).size).toBe(3);
    expect(describeCause({ kind: "policy", code: null }, i18n)).toBe(renderBackendText("zh-CN", { key: "reason.no-rule" }));
  });

  it("契约里没有的词不当作原因码", () => {
    expect(isReasonCode("not-a-code")).toBe(false);
    expect(isReasonCode("")).toBe(false);
    expect(isReasonCode("admin-required")).toBe(true);
  });
});
