import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { ESLint } from "eslint";
import { MODULES } from "../modules/registry";

const src = join(import.meta.dirname, "..");
const repo = join(src, "..");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const ROUTER_IMPORT = /from\s+["'](@tanstack\/react-router|@tanstack\/router-[^"']*|react-router[^"']*)["']/;

describe("路由层边界", () => {
  it("src/navigation/ 与 src/routing/ 以外没有任何文件引用路由库", () => {
    const rel = (f: string) => relative(src, f).replace(/\\/g, "/");
    const offenders = walk(src)
      .filter((f) => /\.(tsx?|jsx?)$/.test(f) && !rel(f).startsWith("routing/") && !rel(f).startsWith("navigation/"))
      .filter((f) => ROUTER_IMPORT.test(readFileSync(f, "utf8")))
      .map(rel);
    expect(offenders).toEqual([]);
  });

  it("仓库里没有 react-router 依赖", () => {
    const pkg = JSON.parse(readFileSync(join(repo, "package.json"), "utf8")) as { dependencies: Record<string, string>; devDependencies: Record<string, string> };
    expect(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).filter((n) => n.startsWith("react-router"))).toEqual([]);
  });

  it("每个模块清单的路径都在生成的路由树里", () => {
    const tree = readFileSync(join(src, "routing/routeTree.gen.ts"), "utf8");
    const block = tree.match(/export interface FileRoutesByTo \{([\s\S]*?)\n\}/)?.[1] ?? "";
    const paths = new Set([...block.matchAll(/"([^"]+)":/g)].map((m) => m[1]));
    expect(MODULES.map((m) => m.path).filter((p) => !paths.has(p) && p !== "/showcase")).toEqual([]);
    expect(paths.has("/showcase")).toBe(false);
  });

  it("lint 拦下反例：layout 引用路由库、深层引用 routing 内部、vite.config 直接引插件", async () => {
    const eslint = new ESLint({ cwd: repo });
    const cases: [string, string][] = [
      ["src/layout/Bad.tsx", 'import { Link } from "@tanstack/react-router";\nexport const x = Link;\n'],
      ["src/layout/Bad2.tsx", 'import { buildHref } from "../navigation/deep-link";\nexport const x = [buildHref];\n'],
      ["src/modules/Bad3.ts", 'import { createBrowserRouter } from "react-router";\nexport const x = createBrowserRouter;\n'],
      ["vite.config.ts", 'import { tanstackRouter } from "@tanstack/router-plugin/vite";\nexport default tanstackRouter;\n'],
    ];
    for (const [file, code] of cases) {
      const [result] = await eslint.lintText(code, { filePath: join(repo, file) });
      const rules = (result?.messages ?? []).map((m) => m.ruleId);
      expect(rules, file).toContain("no-restricted-imports");
    }
  }, 30000);
});
