import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const styles = import.meta.dirname;
const tokens = readFileSync(join(styles, "tokens.css"), "utf8");
const fonts = readFileSync(join(styles, "fonts.css"), "utf8");
const SYSTEM = /PingFang|Microsoft YaHei|Source Han|Noto Sans CJK|system-ui|-apple-system|Segoe UI|Menlo|Cascadia|ui-monospace/;

describe("字体全部内置", () => {
  it("字体栈只有内置字体和通用族名，没有系统字体", () => {
    const stacks = [...tokens.matchAll(/--font-(sans|display|mono|brand):([^;]+);/g)].map((m) => m[2] ?? "");
    expect(stacks).toHaveLength(4);
    for (const stack of stacks) expect(stack).not.toMatch(SYSTEM);
  });

  it("@font-face 不用 local()，全部是打包的 woff2，font-display: block", () => {
    expect(fonts).not.toContain("local(");
    expect(fonts).not.toMatch(/\.woff\)/);
    expect(fonts).not.toContain("font-display: swap");
  });

  it("中文三个别名族都带度量覆盖，得意黑也在", () => {
    for (const family of ["AC CJK Text", "AC CJK Display", "AC CJK Mono", "Smiley Sans", "IBM Plex Sans Variable", "Sora Variable", "JetBrains Mono Variable"]) {
      expect(fonts).toContain(`font-family: "${family}"`);
    }
    expect(fonts.match(/ascent-override/g)?.length ?? 0).toBeGreaterThan(300);
  });
});
