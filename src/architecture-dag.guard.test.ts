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
  runtime: 1,
  control: 1,
  brand: 1,
  "node-scope": 1,
  settings: 1,
  theme: 1,
  i18n: 1,
  api: 1,
  access: 1,
  events: 1,

  // L2: 设计系统、业务复合视图、导航端口、会话与依赖倒置端口
  navigation: 2,
  components: 2,
  "domain-ui": 2,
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
      } else if (fromDir === "domain-ui" && toDir === "layout") {
        violations.push({
          from: normalized,
          fromDir,
          toDir,
          specifier: spec,
          reason: "L2 单向约束：domain-ui 不得反向引用 layout（仅允许 layout → domain-ui）",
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

/**
 * 全量通用组件库纯洁性守卫（src/components/**）：
 * - 整个 src/components/（base + composite + visual + charts）生产代码只能引用同目录 components/* 与 L0 primitive/styles/assets；
 * - 严禁耦合 i18n、settings、theme、contract、access、control、node-scope、navigation、domain-ui、session、events、api、ports、layout、modules、app 等业务/宿主层；
 * - components/base/ 额外限制第三方外部包白名单。
 */
const BASE_UI_KIT_ALLOWED_PACKAGES = new Set(["react", "react-dom", "radix-ui", "lucide-react", "clsx"]);

function findComponentsPurityViolations(files: readonly { relPath: string; content: string }[]): string[] {
  const violations: string[] = [];
  for (const file of files) {
    const normalized = file.relPath.replace(/\\/g, "/");
    const isBase = normalized.startsWith("components/base/");
    const absFile = join(SRC_DIR, normalized);
    const specs = extractModuleSpecifiers(absFile, file.content);
    for (const spec of specs) {
      if (!spec.startsWith(".")) {
        if (isBase) {
          const rootPkg = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0] ?? "";
          if (!BASE_UI_KIT_ALLOWED_PACKAGES.has(rootPkg) && rootPkg !== "motion") {
            violations.push(`${normalized}: 禁止基础原语引用非白名单外部包 "${spec}"`);
          }
        }
        continue;
      }
      const resolved = relative(SRC_DIR, resolve(dirname(absFile), spec)).replace(/\\/g, "/");
      const targetTop = resolved.split("/")[0] ?? resolved;
      if (isBase) {
        const insideBase = resolved.startsWith("components/base/") || resolved === "components/base";
        const insidePrimitiveOrRuntime = targetTop === "primitive" || targetTop === "runtime";
        if (!insideBase && !insidePrimitiveOrRuntime) {
          violations.push(`${normalized}: 基础组件库禁止耦合 ${targetTop}（${spec}）`);
        }
      } else if (targetTop !== "components" && targetTop !== "primitive" && targetTop !== "runtime" && targetTop !== "styles" && targetTop !== "assets") {
        violations.push(`${normalized}: 通用组件库 src/components/ 禁止耦合业务/宿主层 ${targetTop}（${spec}）`);
      }
    }
  }
  return violations;
}

/**
 * 数据内核纯洁性守卫（src/access / src/events / src/session）：
 * - 禁止反向依赖 components / domain-ui / layout / modules / app / routing；
 * - 禁止包含 DOM 视图 JSX 标签（仅允许纯 Context.Provider 包装组件如 AccessProvider）。
 */
const DATA_KERNEL_FORBIDDEN_DIRS = new Set(["components", "domain-ui", "layout", "modules", "app", "routing"]);

function findDataKernelUiViolations(files: readonly { relPath: string; content: string }[]): string[] {
  const violations: string[] = [];
  for (const file of files) {
    const normalized = file.relPath.replace(/\\/g, "/");
    const absFile = join(SRC_DIR, normalized);
    const specs = extractModuleSpecifiers(absFile, file.content);
    for (const spec of specs) {
      if (!spec.startsWith(".")) continue;
      const resolved = relative(SRC_DIR, resolve(dirname(absFile), spec)).replace(/\\/g, "/");
      const targetTop = resolved.split("/")[0] ?? resolved;
      if (DATA_KERNEL_FORBIDDEN_DIRS.has(targetTop)) {
        violations.push(`${normalized}: 数据内核禁止依赖视图/上层目录 ${targetTop}（${spec}）`);
      }
    }

    if (normalized.endsWith(".tsx")) {
      const sf = ts.createSourceFile(absFile, file.content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const visitJsx = (node: ts.Node): void => {
        if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
          const tag = node.tagName.getText(sf);
          const isDomTag = /^[a-z]/.test(tag);
          const isAllowedProvider = tag.endsWith(".Provider") || tag.endsWith("Context");
          if (isDomTag || !isAllowedProvider) {
            const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
            violations.push(`${normalized}:${line + 1}: 数据内核禁止渲染视图组件 <${tag}>（请迁移至 src/domain-ui/）`);
          }
        }
        ts.forEachChild(node, visitJsx);
      };
      visitJsx(sf);
    }
  }
  return violations;
}

/**
 * TypeScript AST 双重强转检查器：拦截任何 `as unknown as T` 绕过类型系统的逃生舱。
 */
function findDoubleUnknownCastViolations(filePath: string, sourceText: string): string[] {
  const kind = filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true, kind);
  const hits: string[] = [];

  function visit(node: ts.Node): void {
    if (
      ts.isAsExpression(node) &&
      ts.isAsExpression(node.expression) &&
      node.expression.type.kind === ts.SyntaxKind.UnknownKeyword
    ) {
      const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
      hits.push(`${filePath}:${line + 1}: 禁止使用 as unknown as 强转（${node.getText(sf).slice(0, 60)}）`);
    }
    ts.forEachChild(node, visit);
  }

  visit(sf);
  return hits;
}


const FORBIDDEN_PRIMITIVE_PACKAGES = [
  "react",
  "react-dom",
  "gsap",
  "motion",
  "@tanstack/react-query",
] as const;

const FORBIDDEN_RUNTIME_TARGETS = new Set<string>([
  "i18n",
  "contract",
  "access",
  "control",
  "navigation",
  "node-scope",
  "session",
  "events",
  "settings",
  "brand",
  "api",
  "theme",
  "components",
  "domain-ui",
  "layout",
  "modules",
  "ports",
  "app",
  "routing",
]);

/** L0 src/primitive/ 零框架纯洁性 AST 守卫：禁止 .tsx、react、react-dom、gsap、motion/* 与 @tanstack/react-query。 */
function findPrimitiveFrameworkViolations(
  files: readonly { readonly relPath: string; readonly content: string }[],
): string[] {
  const violations: string[] = [];
  for (const { relPath, content } of files) {
    if (relPath.endsWith(".tsx")) {
      violations.push(`${relPath}: L0 primitive 禁止 .tsx 视图文件，请迁入 src/runtime/ 或 src/components/`);
    }
    const specs = extractModuleSpecifiers(relPath, content);
    for (const spec of specs) {
      for (const pkg of FORBIDDEN_PRIMITIVE_PACKAGES) {
        if (spec === pkg || spec.startsWith(`${pkg}/`) || spec.startsWith("motion/")) {
          violations.push(`${relPath}: L0 primitive 禁止依赖框架/动效运行时 "${spec}"`);
          break;
        }
      }
    }
  }
  return violations;
}

/** L1 src/runtime/ 零业务内核耦合 AST 守卫：只允许依赖 L0 primitive 与外部运行时库，严禁反向依赖业务域内核。 */
function findRuntimeBusinessViolations(
  files: readonly { readonly relPath: string; readonly content: string }[],
): string[] {
  const violations: string[] = [];
  for (const { relPath, content } of files) {
    const specs = extractModuleSpecifiers(relPath, content);
    const fromAbs = join(SRC_DIR, relPath);
    for (const spec of specs) {
      if (!spec.startsWith(".") && !spec.startsWith("@/")) continue;
      const targetAbs = spec.startsWith("@/")
        ? join(SRC_DIR, spec.slice(2))
        : resolve(dirname(fromAbs), spec);
      const targetRel = relative(SRC_DIR, targetAbs).replace(/\\/g, "/");
      const targetDir = targetRel.split("/")[0] ?? "";
      if (FORBIDDEN_RUNTIME_TARGETS.has(targetDir)) {
        violations.push(`${relPath}: L1 runtime 禁止依赖业务内核/上层目录 "${targetDir}"（via "${spec}"）`);
      }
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
    const cssFiles = [
      ...walkFiles(packsDir, (abs) => abs.endsWith(".css")),
      join(SRC_DIR, "styles", "dark-optical.css"),
    ];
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

  it("src/components/ 全量生产文件（base + composite + visual + charts）100% 领域无关：零业务/宿主层耦合", () => {
    const compDir = join(SRC_DIR, "components");
    const compFiles = walkFiles(
      compDir,
      (abs) => /\.(ts|tsx)$/.test(abs) && !/\.(test|spec)\.(ts|tsx)$/.test(abs),
    ).map((abs) => ({
      relPath: relative(SRC_DIR, abs),
      content: readFileSync(abs, "utf8"),
    }));
    expect(compFiles.length).toBeGreaterThanOrEqual(50);
    expect(findComponentsPurityViolations(compFiles)).toEqual([]);
  });

  it("数据内核目录（access / events / session）零视图组件渲染且零反向依赖 UI 层", () => {
    const kernelFiles = ["access", "events", "session"].flatMap((dir) =>
      walkFiles(
        join(SRC_DIR, dir),
        (abs) => /\.(ts|tsx)$/.test(abs) && !/\.(test|spec)\.(ts|tsx)$/.test(abs),
      ).map((abs) => ({
        relPath: relative(SRC_DIR, abs),
        content: readFileSync(abs, "utf8"),
      })),
    );
    expect(kernelFiles.length).toBeGreaterThanOrEqual(20);
    expect(findDataKernelUiViolations(kernelFiles)).toEqual([]);
  });

  it("全仓非生成生产代码零 as unknown as 类型逃生舱", () => {
    const generated = new Set([
      "routing/routeTree.gen.ts",
      "contract/contract.ts",
      "contract/cli.ts",
    ]);
    const prodFiles = walkFiles(
      SRC_DIR,
      (abs) => /\.(ts|tsx)$/.test(abs) && !/\.(test|spec)\.(ts|tsx)$/.test(abs),
    )
      .map((abs) => ({
        relPath: relative(SRC_DIR, abs).replace(/\\/g, "/"),
        content: readFileSync(abs, "utf8"),
      }))
      .filter(({ relPath }) => !relPath.startsWith("testing/") && !generated.has(relPath));
    expect(prodFiles.length).toBeGreaterThan(200);

    const hits: string[] = [];
    for (const { relPath, content } of prodFiles) {
      hits.push(...findDoubleUnknownCastViolations(relPath, content));
    }
    expect(hits).toEqual([]);
  });

  it("L0 src/primitive/ 100% 零框架化：零 .tsx、零 react/react-dom/gsap/motion/@tanstack/react-query", () => {
    const primFiles = walkFiles(
      join(SRC_DIR, "primitive"),
      (abs) => /\.(ts|tsx)$/.test(abs) && !/\.(test|spec)\.(ts|tsx)$/.test(abs),
    ).map((abs) => ({
      relPath: relative(SRC_DIR, abs).replace(/\\/g, "/"),
      content: readFileSync(abs, "utf8"),
    }));
    expect(primFiles.length).toBeGreaterThanOrEqual(40);
    expect(findPrimitiveFrameworkViolations(primFiles)).toEqual([]);
  });

  it("L1 src/runtime/ 100% 零业务内核耦合：只允许消费 L0 primitive 与运行时引擎", () => {
    const runtimeFiles = walkFiles(
      join(SRC_DIR, "runtime"),
      (abs) => /\.(ts|tsx)$/.test(abs) && !/\.(test|spec)\.(ts|tsx)$/.test(abs),
    ).map((abs) => ({
      relPath: relative(SRC_DIR, abs).replace(/\\/g, "/"),
      content: readFileSync(abs, "utf8"),
    }));
    expect(runtimeFiles.length).toBeGreaterThanOrEqual(20);
    expect(findRuntimeBusinessViolations(runtimeFiles)).toEqual([]);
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

    it("拦下 domain-ui → layout 破坏 L2 单向约束", () => {
      const res = analyzeVirtualFiles([
        { relPath: "domain-ui/composite/Bad.tsx", content: 'import { Sidebar } from "../../layout/Sidebar"; export const x = Sidebar;' },
      ]);
      expect(res.violations).toHaveLength(1);
      expect(res.violations[0]?.reason).toContain("domain-ui 不得反向引用 layout");
    });

    it("拦下 components 全量目录（base / composite / charts / visual）引用业务/宿主层", () => {
      const hits = findComponentsPurityViolations([
        { relPath: "components/base/BadI18n.tsx", content: 'import { useI18n } from "../../i18n/i18n-context"; export const a = useI18n;' },
        { relPath: "components/composite/BadDomain.tsx", content: 'import { ErrorCallout } from "../../domain-ui/composite/ErrorCallout"; export const b = ErrorCallout;' },
        { relPath: "components/charts/BadTheme.tsx", content: 'import { useTheme } from "../../theme/theme-context"; export const c = useTheme;' },
        { relPath: "components/visual/BadScope.tsx", content: 'import { resolveRegionMeta } from "../../node-scope/host-meta"; export const d = resolveRegionMeta;' },
      ]);
      expect(hits).toHaveLength(4);
      expect(hits[0]).toContain("i18n");
      expect(hits[1]).toContain("domain-ui");
      expect(hits[2]).toContain("theme");
      expect(hits[3]).toContain("node-scope");
    });

    it("拦下数据内核（access / events / session）导入 UI 层或渲染视图 JSX", () => {
      const hits = findDataKernelUiViolations([
        { relPath: "access/BadCard.tsx", content: 'import { Button } from "../components/base/Button"; export const C = () => <div className="x"><Button /></div>;' },
        { relPath: "events/BadHint.tsx", content: 'export const H = () => <span>hint</span>;' },
        { relPath: "session/BadMenu.tsx", content: 'import { AccountMenu } from "../domain-ui/session"; export const M = AccountMenu;' },
      ]);
      expect(hits.length).toBeGreaterThanOrEqual(4);
      expect(hits.some((h) => h.includes("components"))).toBe(true);
      expect(hits.some((h) => h.includes("<div>"))).toBe(true);
      expect(hits.some((h) => h.includes("<span>"))).toBe(true);
      expect(hits.some((h) => h.includes("domain-ui"))).toBe(true);
    });

    it("拦下任意生产文件中的 as unknown as 强转", () => {
      const bad = 'export const x = ({} as unknown as { run(): void });';
      const hits = findDoubleUnknownCastViolations("primitive/perf/bad.ts", bad);
      expect(hits).toHaveLength(1);
      expect(hits[0]).toContain("as unknown as");
    });
    it("拦下 L0 primitive 中混入 .tsx / react / gsap / motion", () => {
      const hits = findPrimitiveFrameworkViolations([
        { relPath: "primitive/BadWidget.tsx", content: 'import { useState } from "react"; export const W = () => null;' },
        { relPath: "primitive/bad-anim.ts", content: 'import gsap from "gsap"; export const g = gsap;' },
      ]);
      expect(hits.length).toBeGreaterThanOrEqual(3);
      expect(hits.some((h) => h.includes(".tsx"))).toBe(true);
      expect(hits.some((h) => h.includes('"react"'))).toBe(true);
      expect(hits.some((h) => h.includes('"gsap"'))).toBe(true);
    });

    it("拦下 L1 runtime 反向依赖业务内核（i18n / access / theme / components）", () => {
      const hits = findRuntimeBusinessViolations([
        { relPath: "runtime/bad-i18n.ts", content: 'import { useI18n } from "../i18n/i18n-context"; export const x = useI18n;' },
        { relPath: "runtime/bad-theme.ts", content: 'import { useTheme } from "../theme/theme-context"; export const y = useTheme;' },
      ]);
      expect(hits).toHaveLength(2);
      expect(hits[0]).toContain("i18n");
      expect(hits[1]).toContain("theme");
    });
  });
});
