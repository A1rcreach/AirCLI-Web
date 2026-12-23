import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { BREAKPOINTS } from "../primitive/viewport";

const root = join(import.meta.dirname, "..");
const tokens = readFileSync(join(root, "styles/tokens.css"), "utf8");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

describe("设计 token", () => {
  it("断点常量与 tokens.css 一致", () => {
    for (const [name, px] of Object.entries(BREAKPOINTS)) {
      expect(tokens).toContain(`--breakpoint-${name}: ${px}px;`);
    }
  });

  it("组件与布局里不出现字面量色值，只用变量", () => {
    const files = [...walk(join(root, "components")), ...walk(join(root, "layout"))].filter((f) => /\.(tsx?|css)$/.test(f) && !f.endsWith(".test.tsx"));
    const offenders = files.filter((f) => /#[0-9a-fA-F]{3,8}\b|\brgb\(\s*\d/.test(readFileSync(f, "utf8").replace(/rgb\(255_255_255\/0\.28\)|rgb\(0_0_0\/0\.12\)/g, "")));
    expect(offenders).toEqual([]);
  });

  it("不存在杂物目录", () => {
    const dirs = walk(root).map((f) => f.slice(root.length));
    expect(dirs.some((d) => /\/(common|utils|helpers|misc|shared)\//.test(d))).toBe(false);
  });
});
