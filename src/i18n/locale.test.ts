import { describe, expect, it } from "vitest";
import { CATALOGS, detectLocale, translate } from "./locale";

describe("i18n", () => {
  it("中英文键完全一致且都不为空", () => {
    const zh = Object.keys(CATALOGS["zh-CN"]).sort();
    expect(Object.keys(CATALOGS.en).sort()).toEqual(zh);
    for (const v of Object.values(CATALOGS.en)) expect(v.trim()).not.toBe("");
  });
  it("占位符替换", () => {
    expect(translate("en", "status.version", { version: "1.2" })).toBe("Version 1.2");
  });
  it("语言探测：存储优先，其次浏览器语言", () => {
    expect(detectLocale("en", ["zh-CN"])).toBe("en");
    expect(detectLocale(null, ["zh-TW"])).toBe("zh-CN");
    expect(detectLocale(null, ["fr-FR"])).toBe("en");
  });
});
