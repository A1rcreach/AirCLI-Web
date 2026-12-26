import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const SRC_DIR = resolve(import.meta.dirname);

/**
 * AirCLI-Web 5 层单向依赖架构图（L0 → L4）：
 * 任何顶层目录只能向下依赖更低层级，或同层内保持严格无环（DAG）；
 * 严禁任何向上依赖、双向循环、多节点强连通分量或未登记目录。
 */
export const LAYER_MAP = {
  // L0: 纯底座与领域无关原语（primitive 对外零依赖）
  contract: 0,
  primitive: 0,
  styles: 0,
  assets: 0,

  // L1: 核心平台契约与运行时状态仓
  control: 1,
  brand: 1,
  "node-scope": 1,
  settings: 1,
  theme: 1,
  i18n: 1,
  motion: 1,
  api: 1,
  access: 1,
  events: 1,

  // L2: 设计系统、导航端口、会话与依赖倒置端口
  navigation: 2,
  components: 2,
  session: 2,
  ports: 2,
  layout: 2,

  // L3: 业务领域功能模块
  modules: 3,

  // L4: 应用组合根与路由树装配（app 不得反向依赖 routing）
  app: 4,
  routing: 4,
} as const satisfies Record<string, 0 | 1 | 2 | 3 | 4>;

export type LayerDir = keyof typeof LAYER_MAP;

interface ImportViolation {
  readonly from: string;
  readonly fromDir: string;
  readonly toDir: string;
  readonly specifier: string;
  readonly reason: string;
}

interface DagAnalysisResult {
  readonly violations: readonly ImportViolation[];
  readonly bidirectionalCycles: readonly string[];
  readonly sccs: readonly (readonly string[])[];
  readonly edgeCount: number;
}

function walkFiles(dir: string, predicate: (absPath: string) => boolean): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(abs, predicate));
    } else if (predicate(abs)) {
      out.push(abs);
    }
  }
  return out;
}

/** 用 TypeScript 官方 AST 提取文件中的所有模块依赖说明符（含 import / export-from / 动态 import()）。 */
function extractModuleSpecifiers(filePath: string, sourceText: string): string[] {
  const kind = filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true, kind);
  const specs: string[] = [];

  function visit(node: ts.Node): void {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      specs.push(node.moduleSpecifier.text);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      specs.push(node.moduleSpecifier.text);
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length === 1
    ) {
      const firstArg = node.arguments[0];
      if (firstArg && ts.isStringLiteral(firstArg)) {
        specs.push(firstArg.text);
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sf);
  return specs;
}

/** Tarjan 强连通分量算法：找出有向图中所有节点数 > 1 的环（包含 2 节点及任意长环）。 */
function findStronglyConnectedComponents(adj: ReadonlyMap<string, ReadonlySet<string>>): string[][] {
  const nodes = new Set<string>();
  for (const [u, vs] of adj) {
    nodes.add(u);
    for (const v of vs) nodes.add(v);
  }

  let index = 0;
  const stack: string[] = [];
  const onStack = new Set<string>();
  const indices = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const sccs: string[][] = [];

  function strongConnect(v: string): void {
    indices.set(v, index);
    lowlink.set(v, index);
    index++;
    stack.push(v);
    onStack.add(v);

    for (const w of adj.get(v) ?? []) {
      if (!indices.has(w)) {
        strongConnect(w);
        const vLow = lowlink.get(v) ?? 0;
        const wLow = lowlink.get(w) ?? 0;
        lowlink.set(v, Math.min(vLow, wLow));
      } else if (onStack.has(w)) {
        const vLow = lowlink.get(v) ?? 0;
        const wIdx = indices.get(w) ?? 0;
        lowlink.set(v, Math.min(vLow, wIdx));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const scc: string[] = [];
      for (;;) {
        const w = stack.pop();
        if (w === undefined) break;
        onStack.delete(w);
        scc.push(w);
        if (w === v) break;
      }
      if (scc.length > 1) sccs.push(scc.sort());
    }
  }

  for (const node of nodes) {
    if (!indices.has(node)) strongConnect(node);
  }
  return sccs;
}

/** 纯函数 DAG 审计器：同时支持对真实 src 目录与反向注入合成样本运行同一套判定引擎。 */
function analyzeVirtualFiles(
  files: ReadonlyArray<{ readonly relPath: string; readonly content: string }>,
): DagAnalysisResult {
  const violations: ImportViolation[] = [];
  const adj = new Map<string, Set<string>>();
  let edgeCount = 0;

  for (const { relPath, content } of files) {
    const normalized = relPath.replace(/\\/g, "/");
    const parts = normalized.split("/");
    if (parts.length < 2) continue;
    const fromDir = parts[0];
    if (!fromDir || fromDir === "testing") continue;

    const absFrom = join(SRC_DIR, normalized);
    const specs = extractModuleSpecifiers(absFrom, content);

    for (const spec of specs) {
      if (!spec.startsWith(".") && !spec.startsWith("@/")) continue;
      const absTo = spec.startsWith(".")
        ? resolve(dirname(absFrom), spec)
        : resolve(SRC_DIR, spec.slice(2));
      if (!absTo.startsWith(SRC_DIR)) continue;

      const relTo = relative(SRC_DIR, absTo).replace(/\\/g, "/");
      const toDir = relTo.split("/")[0];
      if (!toDir || toDir === fromDir) continue;

      edgeCount++;
      let targets = adj.get(fromDir);
      if (!targets) {
        targets = new Set<string>();
        adj.set(fromDir, targets);
      }
      targets.add(toDir);

      if (!(fromDir in LAYER_MAP)) {
        violations.push({ from: normalized, fromDir, toDir, specifier: spec, reason: `未登记的顶层目录: ${fromDir}` });
        continue;
      }
      if (!(toDir in LAYER_MAP)) {
        violations.push({ from: normalized, fromDir, toDir, specifier: spec, reason: `引用了未登记的顶层目录: ${toDir}` });
        continue;
      }

      const fromLayer = LAYER_MAP[fromDir as LayerDir];
      const toLayer = LAYER_MAP[toDir as LayerDir];

      if (fromDir === "primitive") {
        violations.push({
          from: normalized,
          fromDir,
          toDir,
          specifier: spec,
          reason: `L0 primitive 必须对外零依赖，禁止引用 ${toDir}`,
        });
      } else if (fromLayer < toLayer) {
        violations.push({
          from: normalized,
          fromDir,
          toDir,
          specifier: spec,
          reason: `禁止向上跨层依赖：L${fromLayer}(${fromDir}) → L${toLayer}(${toDir})`,
        });
      } else if (fromDir === "app" && toDir === "routing") {
        violations.push({
          from: normalized,
          fromDir,
          toDir,
          specifier: spec,
          reason: "L4 单向约束：app 不得反向引用 routing（仅允许 routing → app）",
        });
      }
    }
  }

  const bidirectionalCycles: string[] = [];
  const seenPairs = new Set<string>();
  for (const [a, targets] of adj) {
    for (const b of targets) {
      if (adj.get(b)?.has(a)) {
        const pair = [a, b].sort().join(" <-> ");
        if (!seenPairs.has(pair)) {
          seenPairs.add(pair);
          bidirectionalCycles.push(pair);
        }
      }
    }
  }

  const sccs = findStronglyConnectedComponents(adj);
  return { violations, bidirectionalCycles, sccs, edgeCount };
}

/**
 * 主题包 CSS 5 通道单一所有权检查器：
 * 去除注释后解析规则块，拦截所有直接针对 [data-surface=...] 覆写 box-shadow 或 backdrop-filter 的多头规则。
 */
function findThemePackSurfaceViolations(cssText: string): string[] {
  const stripped = cssText.replace(/\/\*[\s\S]*?\*\//g, "");
  const violations: string[] = [];
  const blockRe = /([^{};@][^{};]*?)\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;
  while ((match = blockRe.exec(stripped)) !== null) {
    const selector = (match[1] ?? "").trim();
    const body = match[2] ?? "";
    if (!/\[data-surface\s*=/.test(selector)) continue;
    if (/\bbox-shadow\s*:/.test(body)) {
      violations.push(`禁止在主题包中对 ${selector} 直接覆写 box-shadow（须交由 @layer materials 消费 5 通道令牌）`);
    }
    if (/\bbackdrop-filter\s*:/.test(body)) {
      violations.push(`禁止在主题包中对 ${selector} 直接覆写 backdrop-filter（须交由 @layer materials 消费 5 通道令牌）`);
    }
  }
  return violations;
}

describe("前端 5 层单向 DAG 与 5 通道光学单一所有权静态守卫", () => {
  it("src/ 下全部生产顶层目录均已登记在 LAYER_MAP，零野目录", () => {
    const dirs = readdirSync(SRC_DIR)
      .filter((name) => statSync(join(SRC_DIR, name)).isDirectory())
      .filter((name) => name !== "testing")
      .sort();
    const registered = Object.keys(LAYER_MAP).sort();
    const unregistered = dirs.filter((d) => !(d in LAYER_MAP));
    expect(unregistered, `存在未登记分层的顶层目录: ${unregistered.join(", ")}`).toEqual([]);
    expect(registered.every((d) => dirs.includes(d) || d === "assets")).toBe(true);
  });

  it("全仓生产代码严格满足 L0→L4 单向 DAG：0 跨层逆向、0 双向循环、0 强连通环", () => {
    const prodFiles = walkFiles(
      SRC_DIR,
      (abs) => /\.(ts|tsx)$/.test(abs) && !/\.(test|spec)\.(ts|tsx)$/.test(abs),
    ).map((abs) => ({
      relPath: relative(SRC_DIR, abs),
      content: readFileSync(abs, "utf8"),
    }));

    const result = analyzeVirtualFiles(prodFiles);
    expect(result.edgeCount).toBeGreaterThan(100);
    expect(result.violations).toEqual([]);
    expect(result.bidirectionalCycles).toEqual([]);
    expect(result.sccs).toEqual([]);
  });

  it("全仓所有主题包（src/theme/packs/**/*.css）严禁直接对 [data-surface=...] 覆写 box-shadow 或 backdrop-filter", () => {
    const packsDir = join(SRC_DIR, "theme", "packs");
    const cssFiles = walkFiles(packsDir, (abs) => abs.endsWith(".css"));
    expect(cssFiles.length).toBeGreaterThanOrEqual(2);

    const allViolations: string[] = [];
    for (const file of cssFiles) {
      const rel = relative(SRC_DIR, file);
      const hits = findThemePackSurfaceViolations(readFileSync(file, "utf8"));
      for (const hit of hits) allViolations.push(`${rel}: ${hit}`);
    }
    expect(allViolations).toEqual([]);
  });

  it("src/styles/materials.css 零旧 @supports not at-rule(@property) 双轨兜底残留", () => {
    const matCss = readFileSync(join(SRC_DIR, "styles", "materials.css"), "utf8");
    expect(matCss).not.toContain("@supports not at-rule(@property)");
  });

  describe("反向样本注入验证（证明每条守卫均可确定性拦下违规）", () => {
    it("拦下 modules → app 向上跨层引用", () => {
      const res = analyzeVirtualFiles([
        { relPath: "modules/bad/Page.tsx", content: 'import { AppFrame } from "../../app/AppFrame"; export const x = AppFrame;' },
      ]);
      expect(res.violations).toHaveLength(1);
      expect(res.violations[0]?.reason).toContain("L3(modules) → L4(app)");
    });

    it("拦下 theme → modules/settings-ui 向上跨层引用", () => {
      const res = analyzeVirtualFiles([
        { relPath: "theme/Bad.tsx", content: 'import { SettingList } from "../modules/settings-ui/SettingList"; export const x = SettingList;' },
      ]);
      expect(res.violations).toHaveLength(1);
      expect(res.violations[0]?.reason).toContain("L1(theme) → L3(modules)");
    });

    it("拦下 primitive → brand 破坏 L0 纯洁性", () => {
      const res = analyzeVirtualFiles([
        { relPath: "primitive/Bad.tsx", content: 'import { BrandMark } from "../brand"; export const x = BrandMark;' },
      ]);
      expect(res.violations).toHaveLength(1);
      expect(res.violations[0]?.reason).toContain("primitive 必须对外零依赖");
    });

    it("拦下 app → routing 破坏 L4 单向约束", () => {
      const res = analyzeVirtualFiles([
        { relPath: "app/Bad.tsx", content: 'import { RouterHost } from "../routing/RouterHost"; export const x = RouterHost;' },
      ]);
      expect(res.violations).toHaveLength(1);
      expect(res.violations[0]?.reason).toContain("app 不得反向引用 routing");
    });

    it("拦下动态 import() 绕过写法与 3 节点强连通环（A → B → C → A）", () => {
      const res = analyzeVirtualFiles([
        { relPath: "i18n/A.ts", content: 'export const load = () => import("../theme/ThemeProvider");' },
        { relPath: "theme/B.ts", content: 'export * from "../settings/store";' },
        { relPath: "settings/C.ts", content: 'import { load } from "../i18n/A"; export const x = load;' },
      ]);
      expect(res.sccs).toEqual([["i18n", "settings", "theme"]]);
    });

    it("拦下主题包 CSS 对 [data-surface=...] 直接覆写 box-shadow 与 backdrop-filter", () => {
      const evilCss = `
        @layer theme-override {
          [data-surface-mode="refractive"] [data-surface="panel"] {
            box-shadow: 0 0 24px rgb(255 255 255 / 0.5);
            backdrop-filter: blur(12px);
          }
        }
      `;
      const hits = findThemePackSurfaceViolations(evilCss);
      expect(hits).toHaveLength(2);
      expect(hits[0]).toContain("box-shadow");
      expect(hits[1]).toContain("backdrop-filter");
    });
  });
});
