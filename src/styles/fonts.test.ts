import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const styles = import.meta.dirname;
const tokens = readFileSync(join(styles, "tokens.css"), "utf8");
const fonts = readFileSync(join(styles, "fonts.css"), "utf8");
const SYSTEM = /PingFang|Microsoft YaHei|Source Han|Noto Sans CJK|system-ui|-apple-system|Segoe UI|Menlo|Cascadia|ui-monospace/;
const LEGACY_FAMILIES = ["AC CJK Text", "AC CJK Display", "AC CJK Mono", "Smiley Sans"];
const BUILTIN_FAMILIES = [
  "IBM Plex Sans Variable",
  "Sora Variable",
  "JetBrains Mono Variable",
  "AC CJK",
];

describe("字体管线与内置字体守卫", () => {
  it("字体栈只使用内置字体和通用族名，无系统字体且无已废弃旧字族", () => {
    const stacks = [...tokens.matchAll(/--font-(sans|display|mono|brand):([^;]+);/g)].map((m) => m[2] ?? "");
    expect(stacks).toHaveLength(4);
    for (const stack of stacks) {
      expect(stack).not.toMatch(SYSTEM);
      expect(stack).toContain('"AC CJK"');
      for (const legacy of LEGACY_FAMILIES) {
        expect(stack).not.toContain(legacy);
      }
    }
  });

  it("@font-face 不用 local()，只打包 woff2，并统一使用 font-display: swap 避免 FOIT", () => {
    expect(fonts).not.toContain("local(");
    expect(fonts).not.toMatch(/\.woff\)/);
    expect(fonts).not.toContain("font-display: block");
    expect(fonts).toContain("font-display: swap");
  });

  it("仅注册 4 套标准内置字族，禁止重复生成同一 woff2 分片或回退到已废弃字族", () => {
    const declaredFamilies = new Set(
      [...fonts.matchAll(/font-family:\s*"([^"]+)"/g)].map((m) => m[1]),
    );
    expect([...declaredFamilies].sort()).toEqual([...BUILTIN_FAMILIES].sort());

    for (const legacy of LEGACY_FAMILIES) {
      expect(fonts).not.toContain(legacy);
    }

    const woff2Urls = [...fonts.matchAll(/url\(([^)]+\.woff2)\)/g)].map((m) => m[1]);
    expect(woff2Urls.length).toBeGreaterThan(100);
    expect(new Set(woff2Urls).size).toBe(woff2Urls.length);
  });

  it("统一中文分片 AC CJK 带有完整纵向度量覆盖（ascent/descent/line-gap）", () => {
    const cjkFaces = (fonts.match(/@font-face\s*\{[^}]*font-family:\s*"AC CJK"[^}]*\}/g) ?? []);
    expect(cjkFaces.length).toBeGreaterThanOrEqual(100);
    for (const face of cjkFaces) {
      expect(face).toContain("ascent-override:");
      expect(face).toContain("descent-override:");
      expect(face).toContain("line-gap-override:");
    }
  });
});
