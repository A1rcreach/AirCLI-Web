import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { cliCommands } from "./cli";
import { messages as contractMessages } from "./contract";
import { en } from "../i18n/messages/en";
import { zhCN } from "../i18n/messages/zh-CN";

/** 命令的词路径：airctl 之后连续的小写词（遇到占位符、可选项、选项即止），如 `cert remote-cli issue` */
const WORD = /^[a-z][a-z0-9-]*$/;
const pathOf = (usage: string) => {
  const words: string[] = [];
  for (const w of usage.split(/\s+/).slice(1)) {
    if (!WORD.test(w)) break;
    words.push(w);
  }
  return words;
};
const PATHS = cliCommands.map(pathOf);
const startsWith = (a: readonly string[], b: readonly string[]) => b.length <= a.length && b.every((w, i) => a[i] === w);

/** 作为字面名字出现的 airctl：加引号的“airctl”，或名字前缀 airctl-（如单元名 airctl-ctl.service） */
const isLiteralName = (text: string, at: number, end: number) => text[end] === "-" || (/[“"「'`]/.test(text[at - 1] ?? "") && /[”"」'`]/.test(text[end] ?? ""));

/**
 * 文字里每一处 airctl 都得是真命令：要么以某条命令的词路径开头（后面可跟实参），要么是某组命令的前缀（如 `airctl cert channel`）。
 * 光秃秃的 airctl 也算错：产品名是 AirCreach，airctl 只作命令行的名字出现在命令里；作字面名字（见 isLiteralName）除外。
 */
function badMentions(text: string): string[] {
  return [...text.matchAll(/airctl((?:[ \t]+[a-z][a-z0-9-]*)*)/g)]
    .filter((m) => !isLiteralName(text, m.index, m.index + 6))
    .map((m) => ({ full: m[0], words: (m[1] ?? "").trim().split(/\s+/).filter(Boolean) }))
    .filter(({ words }) => !(words.length > 0 && PATHS.some((p) => startsWith(words, p) || startsWith(p, words))))
    .map(({ full }) => full);
}

const root = join(import.meta.dirname, "..");
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

describe("界面里的 airctl 命令", () => {
  it("命令表从后端 cli.md 同步而来，非空", () => {
    expect(PATHS.length).toBeGreaterThan(100);
    expect(PATHS).toContainEqual(["cert", "remote-cli", "issue"]);
  });

  it("判定：真命令、命令组、带实参通过；不存在的命令与光秃秃的 airctl 不通过", () => {
    expect(badMentions("用 airctl identity oidc client create grafana 新建")).toEqual([]);
    expect(badMentions("见 airctl cert channel")).toEqual([]);
    expect(badMentions("airctl oidc client create")).toEqual(["airctl oidc client create"]);
    expect(badMentions("由 airctl 管理")).toEqual(["airctl"]);
    expect(badMentions("名字 “airctl” 和以 airctl- 开头的名字")).toEqual([]);
  });

  it("两种语言的界面文案里提到的 airctl 命令都在命令表里", () => {
    const bad = [en, zhCN].flatMap((m) => Object.entries(m).flatMap(([k, v]) => badMentions(v).map((b) => k + ": " + b)));
    expect(bad).toEqual([]);
  });

  it("源码（不含测试）的字符串里写出的 airctl 命令都在命令表里（不含测试替身：它们照抄后端的英文细节；光秃秃的 airctl 在源码里是数据，如账号名，不查）", () => {
    const files = walk(root).filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f) && !f.endsWith("/testing.ts") && !f.includes("/contract/") && !f.includes("/i18n/messages/") && !f.endsWith("routeTree.gen.ts"));
    const bad = files.flatMap((f) => {
      const literals = readFileSync(f, "utf8").match(/"[^"\n]*"|`[^`]*`/g) ?? [];
      return literals.flatMap((s) => badMentions(s).filter((b) => b !== "airctl").map((b) => relative(root, f) + ": " + b));
    });
    expect(bad).toEqual([]);
  });

  it("契约 messages（后端文案）里提到的 airctl 命令都在命令表里", () => {
    const bad = contractMessages.flatMap((m) => [m.text.en, m.text["zh-CN"]].flatMap((v) => badMentions(v).map((b) => m.key + ": " + b)));
    expect(bad).toEqual([]);
  });
});
