import { describe, expect, it } from "vitest";
import { filterCommands } from "./command-filter";
import type { Command } from "../../primitive/command-bus";

const cmd = (id: string, label: string, keywords: string[] = []): Command => ({ id, label, group: "g", keywords, run: () => undefined });

describe("filterCommands", () => {
  const list = [cmd("a", "服务", ["services"]), cmd("b", "网关和站点", ["gateway"]), cmd("c", "审计", ["audit"])];
  it("空查询返回全部", () => expect(filterCommands(list, " ")).toHaveLength(3));
  it("中文与关键字都能命中，前缀优先", () => {
    expect(filterCommands(list, "网关").map((c) => c.id)).toEqual(["b"]);
    expect(filterCommands(list, "gw").map((c) => c.id)).toEqual(["b"]);
    expect(filterCommands(list, "aud")[0]?.id).toBe("c");
  });
});
