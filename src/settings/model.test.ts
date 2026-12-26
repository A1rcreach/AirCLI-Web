import { describe, expect, it } from "vitest";
import { settingValuesEqual } from "./model";

describe("settingValuesEqual 配置值结构等价", () => {
  it("正确比对基本类型、null、undefined 与特殊数值", () => {
    expect(settingValuesEqual("dark", "dark")).toBe(true);
    expect(settingValuesEqual("dark", "light")).toBe(false);
    expect(settingValuesEqual(100, 100)).toBe(true);
    expect(settingValuesEqual(100, "100")).toBe(false);
    expect(settingValuesEqual(true, false)).toBe(false);
    expect(settingValuesEqual(null, null)).toBe(true);
    expect(settingValuesEqual(null, undefined)).toBe(false);
    expect(settingValuesEqual(Number.NaN, Number.NaN)).toBe(true);
  });

  it("正确按元素结构比对数组与嵌套对象", () => {
    expect(settingValuesEqual(["a", "b"], ["a", "b"])).toBe(true);
    expect(settingValuesEqual(["a", "b"], ["b", "a"])).toBe(false);
    expect(settingValuesEqual(["a"], ["a", "b"])).toBe(false);
    expect(settingValuesEqual({ a: 1, b: [2, 3] }, { b: [2, 3], a: 1 })).toBe(true);
    expect(settingValuesEqual({ a: 1 }, { a: 1, b: undefined })).toBe(false);
  });
});
