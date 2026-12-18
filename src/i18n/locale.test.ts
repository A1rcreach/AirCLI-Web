import { describe, expect, it } from "vitest";
import { CATALOGS, detectLocale, translate } from "./locale";

describe("i18n", () => {
  it("中英文键完全一致且译文均非空", () => {
    const zh = Object.keys(CATALOGS["zh-CN"]).sort();
    expect(Object.keys(CATALOGS.en).sort()).toEqual(zh);
    for (const v of Object.values(CATALOGS["zh-CN"])) expect(v.trim()).not.toBe("");
    for (const v of Object.values(CATALOGS.en)) expect(v.trim()).not.toBe("");
  });
  it("占位符替换", () => {
    expect(translate("en", "status.version", { version: "1.2" })).toBe("Version 1.2");
  });
  it("语言探测（ui.locale 为 auto）：浏览器语言以 zh 开头用中文", () => {
    expect(detectLocale(["zh-TW"])).toBe("zh-CN");
    expect(detectLocale(["fr-FR"])).toBe("en");
  });
});
