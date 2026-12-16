import { describe, expect, it } from "vitest";
import { inventoryPhase, parseInventory } from "./inventory";

describe("parseInventory", () => {
  it("解析后端库存摘要，可选字段缺省", () => {
    const r = parseInventory(JSON.stringify({ services: [{ name: "web", kind: "server", runtime: "docker", origin: "managed", installed: true, phase: "running", ports: [80] }, { name: "db", kind: "server", runtime: "docker", origin: "adopted", installed: true }] }));
    expect(r).toEqual({ ok: true, services: [
      { name: "web", kind: "server", runtime: "docker", origin: "managed", installed: true, phase: "running", ports: [80] },
      { name: "db", kind: "server", runtime: "docker", origin: "adopted", installed: true, phase: "", ports: [] },
    ] });
  });

  it("空清单合法", () => {
    expect(parseInventory('{"services":[]}')).toEqual({ ok: true, services: [] });
  });

  it.each([
    "",
    "not json",
    "[]",
    "null",
    '{"role":"hub"}',
    '{"services":["web"]}',
    '{"services":[{"name":"web"}]}',
    '{"services":[{"name":"web","kind":"a","runtime":"docker","origin":"managed","installed":"yes"}]}',
    '{"services":[{"name":"web","kind":"a","runtime":"docker","origin":"managed","installed":true,"ports":["80"]}]}',
  ])("格式不符返回失败：%s", (raw) => {
    expect(parseInventory(raw)).toEqual({ ok: false });
  });

  it("缺失或不认识的相位按未知", () => {
    expect(inventoryPhase("")).toBe("unknown");
    expect(inventoryPhase("weird")).toBe("unknown");
    expect(inventoryPhase("running")).toBe("running");
  });
});
