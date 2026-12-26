import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { detectLocale, isMessageKey, tKey, translate } from "./locale";
import { ensureCatalog, installCatalogForTests, resetCatalogRegistryForTests } from "./catalog-registry";
import { zhCN } from "./messages/zh-CN";
import { en } from "./messages/en";
import { devZhCN } from "./messages/dev";
import type { Messages } from "./locale-types";

function placeholders(s: string): string[] {
  return [...new Set([...s.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1] ?? ""))].sort();
}

describe("i18n", () => {
  beforeAll(async () => {
    resetCatalogRegistryForTests();
    installCatalogForTests("zh-CN", zhCN as Messages);
    installCatalogForTests("en", en as Messages);
    await ensureCatalog("zh-CN");
    await ensureCatalog("en");
  });

  it("中英文键完全一致且译文均非空", () => {
    const zhKeys = Object.keys(zhCN).sort();
    expect(Object.keys(en).sort()).toEqual(zhKeys);
    for (const v of Object.values(zhCN)) expect(v.trim()).not.toBe("");
    for (const v of Object.values(en)) expect(v.trim()).not.toBe("");
  });
  it("中英文占位符集合完全一致", () => {
    const mismatches: string[] = [];
    for (const key of Object.keys(zhCN) as (keyof typeof zhCN)[]) {
      const zhPh = placeholders(zhCN[key]);
      const enPh = placeholders(en[key]);
      if (zhPh.join(",") !== enPh.join(",")) {
        mismatches.push(`${key}: zh={${zhPh.join(",")}} en={${enPh.join(",")}}`);
      }
    }
    expect(mismatches).toEqual([]);
  });
  it("占位符替换", () => {
    expect(translate("en", "confirm.holdHint", { seconds: "1.2" })).toBe(
      "Hold for 1.2s to confirm; release to cancel. Keyboard: hold Space or Enter.",
    );
  });
  it("tKey 与 isMessageKey 编译期/运行时行为", () => {
    const t = (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate("en", key, vars);
    expect(isMessageKey("shell.theme.dark")).toBe(true);
    expect(isMessageKey("nonexistent.key.xyz")).toBe(false);
    expect(tKey(t, "shell.theme.", "dark")).toBe(translate("en", "shell.theme.dark"));
    expect(tKey(t, "monitor.scope.", "all", ".desc")).toBe(translate("en", "monitor.scope.all.desc"));
  });
  it("语言探测（ui.locale 为 auto）：浏览器语言以 zh 开头用中文", () => {
    expect(detectLocale(["zh-TW"])).toBe("zh-CN");
    expect(detectLocale(["fr-FR"])).toBe("en");
  });
  it("生产目录没有不可达词条", () => {
    const { literals, prefixes } = scanSources();
    const dead = Object.keys(zhCN).filter((key) => !reachable(key, literals, prefixes));
    expect(dead).toEqual([]);
  });
  it("开发目录只对开发引用校验", () => {
    const { literals, prefixes } = scanSources();
    const dead = Object.keys(devZhCN).filter((key) => !reachable(key, literals, prefixes));
    expect(dead).toEqual([]);
  });
  it("仅装载英文目录（未装载 zh-CN）时 isMessageKey 与 tKey 仍正常工作", () => {
    resetCatalogRegistryForTests();
    installCatalogForTests("en", en as Messages);
    const t = (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate("en", key, vars);
    expect(isMessageKey("shell.theme.dark")).toBe(true);
    expect(isMessageKey("nonexistent.key.xyz")).toBe(false);
    expect(tKey(t, "shell.theme.", "dark")).toBe(en["shell.theme.dark"]);
    expect(tKey(t, "monitor.scope.", "all", ".desc")).toBe(en["monitor.scope.all.desc"]);
    installCatalogForTests("zh-CN", zhCN as Messages);
  });
  it("ensureCatalog 并发共享同一 Promise 且可切换语言", async () => {
    resetCatalogRegistryForTests();
    const [a, b] = await Promise.all([ensureCatalog("en"), ensureCatalog("en")]);
    expect(a).toBe(b);
    expect(a["shell.theme.dark"]).toBeTruthy();
    const zh = await ensureCatalog("zh-CN");
    expect(zh["shell.theme.dark"]).toBeTruthy();
    expect(zh["shell.theme.dark"]).not.toEqual(a["shell.theme.dark"]);
  });
});

function reachable(key: string, literals: Set<string>, prefixes: string[]): boolean {
  if (literals.has(key)) return true;
  return prefixes.some((p) => key.startsWith(p));
}

function scanSources(): { literals: Set<string>; prefixes: string[] } {
  const src = join(import.meta.dirname, "..");
  const literals = new Set<string>();
  const prefixes = new Set<string>();
  for (const file of walk(src)) {
    const rel = relative(src, file).replaceAll("\\", "/");
    if (rel.startsWith("i18n/messages/") || rel.startsWith("contract/") || /\.test\./.test(rel)) continue;
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(/["'`]([A-Za-z][\w-]*(?:\.[A-Za-z0-9_-]+)+)["'`]/g)) {
      if (m[1]) literals.add(m[1]);
    }
    for (const m of text.matchAll(/\b(?:t|tOr|hasMessage|labelBase)\b[\s\S]{0,240}/g)) {
      const chunk = m[0] ?? "";
      for (const p of chunk.matchAll(/["']([A-Za-z][\w.-]*\.)["']\s*\+/g)) if (p[1]) prefixes.add(p[1]);
      for (const p of chunk.matchAll(/`([A-Za-z][\w.-]*\.)\$\{/g)) if (p[1]) prefixes.add(p[1]);
      for (const p of chunk.matchAll(/labelBase\s*[=:]\s*\{?\s*["']([A-Za-z][\w.-]*\.)/g)) if (p[1]) prefixes.add(p[1]);
    }
    for (const p of text.matchAll(/["']([A-Za-z][\w.-]*\.)["']\s*\+/g)) if (p[1]) prefixes.add(p[1]);
    for (const p of text.matchAll(/`([A-Za-z][\w.-]*\.)\$\{/g)) if (p[1]) prefixes.add(p[1]);
    for (const p of text.matchAll(/labelBase\s*[=:]\s*\{?\s*["']([A-Za-z][\w.-]*\.)/g)) if (p[1]) prefixes.add(p[1]);
    for (const p of text.matchAll(/\btKey\s*\(\s*[^,]+,\s*["']([A-Za-z][\w.-]*\.)["']/g)) if (p[1]) prefixes.add(p[1]);
  }
  return { literals, prefixes: [...prefixes] };
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...walk(path));
    else if (/\.(ts|tsx)$/.test(name)) out.push(path);
  }
  return out;
}

