import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const src = import.meta.dirname;
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const isTestOnly = (rel: string) => /\.test\.tsx?$/.test(rel) || rel.startsWith("testing/") || /(^|\/)testing\.tsx?$/.test(rel);
const runtime = walk(src)
  .filter((f) => /\.tsx?$/.test(f))
  .map((f) => ({ rel: relative(src, f).replace(/\\/g, "/"), text: readFileSync(f, "utf8") }))
  .filter((f) => !isTestOnly(f.rel) && f.rel !== "routing/routeTree.gen.ts");

describe("架构：运行时没有假实现", () => {
  it("运行时代码不引用任何测试替身模块（*/testing）", () => {
    expect(runtime.filter((f) => /from\s+["'][^"']*\/testing["']/.test(f.text)).map((f) => f.rel)).toEqual([]);
  });
  it("运行时代码里没有 fake / mock / demo 数据源", () => {
    expect(runtime.filter((f) => /fake|mock|demo[-_A-Z]/i.test(f.rel + "\n" + f.text.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ""))).map((f) => f.rel)).toEqual([]);
  });
  it("数据源只在应用装配点用控制服务实现创建", () => {
    const call = /(?<!function )create(Ctl[A-Za-z]*Source|ControlTransport)\(/;
    const users = runtime.filter((f) => call.test(f.text)).map((f) => f.rel);
    expect(users.filter((r) => r !== "app/sources.ts")).toEqual([]);
  });
});

describe("架构：唯一的快捷键分发", () => {
  it("只有 primitive/keyboard/ShortcutProvider 监听 keydown（全局）", () => {
    expect(runtime.filter((f) => /(window|document)\.addEventListener\(\s*["']keydown/.test(f.text)).map((f) => f.rel)).toEqual(["primitive/keyboard/ShortcutProvider.tsx"]);
  });
});
