import { describe, expect, it } from "vitest";
import ts from "typescript";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { THEMES } from "./theme/theme";
import { ops } from "./contract/catalog/ops";

const src = import.meta.dirname;
const walk = (d: string): string[] =>
  readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const isTestOnly = (rel: string) =>
  /\.test\.tsx?$/.test(rel) || rel.startsWith("testing/") || /(^|\/)testing\.tsx?$/.test(rel);

const astCache = new Map<string, ts.SourceFile>();
function parseSourceFile(rel: string, text: string, setParentNodes = false): ts.SourceFile {
  const key = `${rel}:${setParentNodes ? 1 : 0}`;
  const cached = astCache.get(key);
  if (cached && cached.text === text) return cached;
  if (!setParentNodes) {
    const withParents = astCache.get(`${rel}:1`);
    if (withParents && withParents.text === text) return withParents;
  }
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, setParentNodes, rel.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  astCache.set(key, sf);
  return sf;
}

const runtime = walk(src)
  .filter((f) => /\.tsx?$/.test(f))
  .map((f) => ({ rel: relative(src, f).replace(/\\/g, "/"), text: readFileSync(f, "utf8") }))
  .filter((f) => !isTestOnly(f.rel) && f.rel !== "routing/routeTree.gen.ts");

function importedModules(text: string): string[] {
  const out: string[] = [];
  const re = /from\s+["']([^"']+)["']/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m[1]) out.push(m[1]);
  }
  return out;
}

describe("架构：运行时没有假实现", () => {
  it("运行时代码不引用任何测试替身模块（*/testing）", () => {
    expect(runtime.filter((f) => /from\s+["'][^"']*\/testing["']/.test(f.text)).map((f) => f.rel)).toEqual([]);
  });
  it("运行时代码里没有 fake / mock / demo 数据源", () => {
    expect(
      runtime
        .filter((f) => /fake|mock|demo[-_A-Z]/i.test(f.rel + "\n" + f.text.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, "")))
        .map((f) => f.rel),
    ).toEqual([]);
  });
  it("数据源只在应用装配点用控制服务实现创建", () => {
    const call = /(?<!function )create(Ctl[A-Za-z]*Source|ControlTransport)\(/;
    const users = runtime.filter((f) => call.test(f.text)).map((f) => f.rel);
    expect(users.filter((r) => r !== "app/sources.ts")).toEqual([]);
  });
});

describe("架构：唯一的快捷键分发", () => {
  it("只有 runtime/keyboard/ShortcutProvider 监听 keydown（全局）", () => {
    expect(
      runtime
        .filter((f) => /(window|document)\.addEventListener\(\s*["']keydown/.test(f.text))
        .map((f) => f.rel),
    ).toEqual(["runtime/keyboard/ShortcutProvider.tsx"]);
  });
});

describe("架构：严格分层、品牌抽取与多主题守卫", () => {
  it("禁止 common / utils / helpers / misc / shared 杂物目录", () => {
    const allRel = walk(src).map((f) => relative(src, f).replace(/\\/g, "/"));
    expect(allRel.filter((r) => /(^|\/)(common|utils|helpers|misc|shared)\//.test(r))).toEqual([]);
  });

  it("src/brand 完全独立：不反向依赖 theme / settings / layout / modules，且零硬编码色值", () => {
    const brandFiles = runtime.filter((f) => f.rel.startsWith("brand/"));
    expect(brandFiles.length).toBeGreaterThan(0);

    const badImports = brandFiles.filter((f) =>
      importedModules(f.text).some((imp) => /\.\.\/(theme|settings|layout|modules|app|routing)/.test(imp)),
    );
    expect(badImports.map((f) => f.rel)).toEqual([]);

    const hardcodedColors = brandFiles.filter((f) => /#[0-9a-fA-F]{3,8}\b|\brgba?\(\s*\d/.test(f.text));
    expect(hardcodedColors.map((f) => f.rel)).toEqual([]);
  });

  it("src/layout 不反向依赖 src/modules（导航与面包屑由 app 装配注入）", () => {
    const layoutFiles = runtime.filter((f) => f.rel.startsWith("layout/"));
    const offenders = layoutFiles.filter((f) =>
      importedModules(f.text).some((imp) => /\.\.\/modules/.test(imp)),
    );
    expect(offenders.map((f) => f.rel)).toEqual([]);
  });

  it("每套主题在 tokens.css 中均完整定义必需的 --brand-* 令牌", () => {
    const tokens = readFileSync(join(src, "styles/tokens.css"), "utf8");
    const requiredTokens = [
      "--brand-ribbon-start",
      "--brand-ribbon-mid",
      "--brand-ribbon-end",
      "--brand-highlight",
      "--brand-orbit-line",
      "--brand-star-glow",
      "--brand-aurora-field",
      "--brand-edge-glow",
    ];
    for (const theme of THEMES) {
      const marker = `[data-theme="${theme}"]`;
      const idx = tokens.indexOf(marker);
      expect(idx, `缺少主题块 ${marker}`).toBeGreaterThan(-1);
      const blockEnd = tokens.indexOf("}", idx);
      const block = tokens.slice(idx, blockEnd);
      for (const tok of requiredTokens) {
        expect(block, `主题 ${theme} 缺少令牌 ${tok}`).toContain(tok);
      }
    }
  });
});

type RGBA = { r: number; g: number; b: number; a: number };

function extractCssVars(block: string): Record<string, string> {
  const vars: Record<string, string> = {};
  const re = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block)) !== null) {
    if (m[1] && m[2]) vars[m[1]] = m[2].trim();
  }
  return vars;
}

function parseCssColor(raw: string): RGBA {
  const s = raw.trim();
  if (s.startsWith("#")) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      return {
        r: parseInt(hex.slice(0, 1).repeat(2), 16),
        g: parseInt(hex.slice(1, 2).repeat(2), 16),
        b: parseInt(hex.slice(2, 3).repeat(2), 16),
        a: 1,
      };
    }
    if (hex.length === 6) {
      return {
        r: parseInt(hex.slice(0, 2), 16),
        g: parseInt(hex.slice(2, 4), 16),
        b: parseInt(hex.slice(4, 6), 16),
        a: 1,
      };
    }
  }
  const m = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[/,]\s*([\d.]+%?))?\s*\)$/i);
  if (m) {
    let a = 1;
    if (m[4]) a = m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a };
  }
  throw new Error(`无法解析颜色值: ${raw}`);
}

function compositeOver(fg: RGBA, bg: RGBA): RGBA {
  const a = fg.a;
  return {
    r: fg.r * a + bg.r * (1 - a),
    g: fg.g * a + bg.g * (1 - a),
    b: fg.b * a + bg.b * (1 - a),
    a: 1,
  };
}

function relativeLuminance(c: RGBA): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
}

function contrastRatio(c1: RGBA, c2: RGBA): number {
  const l1 = relativeLuminance(c1);
  const l2 = relativeLuminance(c2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe("架构：WCAG 对比度与 CSS 分层质量守卫", () => {
  it("每套主题核心前景/背景色对均满足 WCAG AA 对比度下限（含半透明画布合成）", () => {
    const tokens = readFileSync(join(src, "styles/tokens.css"), "utf8");
    const rootIdx = tokens.indexOf(":root {");
    const rootVars = extractCssVars(tokens.slice(rootIdx, tokens.indexOf("\n}", rootIdx)));

    const themeBlocks: Record<string, Record<string, string>> = {};
    for (const theme of THEMES) {
      const marker = `[data-theme="${theme}"] {`;
      const idx = tokens.indexOf(marker);
      expect(idx, `缺少主题块 ${marker}`).toBeGreaterThan(-1);
      themeBlocks[theme] = extractCssVars(tokens.slice(idx, tokens.indexOf("\n}", idx)));
    }

    const resolve = (theme: string, name: string, depth = 0): string => {
      if (depth > 8) throw new Error(`循环变量引用: ${name}`);
      const raw = themeBlocks[theme]?.[name] ?? themeBlocks.dark?.[name] ?? rootVars[name];
      if (!raw) throw new Error(`主题 ${theme} 缺少颜色令牌 ${name}`);
      const m = raw.match(/^var\((--[a-z0-9-]+)(?:\s*,\s*([^)]+))?\)$/);
      if (m?.[1]) return resolve(theme, m[1], depth + 1);
      return raw;
    };

    for (const theme of THEMES) {
      const page = parseCssColor(resolve(theme, "--color-bg-page"));
      const stage = compositeOver(parseCssColor(resolve(theme, "--color-bg-stage")), page);
      const surface = compositeOver(parseCssColor(resolve(theme, "--color-bg-surface")), page);
      const overlay = compositeOver(parseCssColor(resolve(theme, "--color-bg-overlay")), page);
      const accentSolid = compositeOver(parseCssColor(resolve(theme, "--color-accent-solid")), surface);

      const textPrimary = parseCssColor(resolve(theme, "--color-text-primary"));
      const textSecondary = parseCssColor(resolve(theme, "--color-text-secondary"));
      const textTertiary = parseCssColor(resolve(theme, "--color-text-tertiary"));
      const textOnAccent = parseCssColor(resolve(theme, "--color-text-on-accent"));
      const accentText = parseCssColor(resolve(theme, "--color-accent-text"));

      expect(contrastRatio(textPrimary, stage), `${theme}: text-primary on bg-stage`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(textPrimary, surface), `${theme}: text-primary on bg-surface`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(textPrimary, overlay), `${theme}: text-primary on bg-overlay`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(textSecondary, surface), `${theme}: text-secondary on bg-surface`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(textTertiary, surface), `${theme}: text-tertiary on bg-surface`).toBeGreaterThanOrEqual(3.0);
      expect(contrastRatio(textOnAccent, accentSolid), `${theme}: text-on-accent on accent-solid`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(accentText, surface), `${theme}: accent-text on bg-surface`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("样式入口显式声明 @layer 优先级，materials.css 与 motion.css 零散落 [data-theme] 硬特判", () => {
    const appCss = readFileSync(join(src, "styles/app.css"), "utf8");
    expect(appCss).toContain("@layer theme, base, tokens, components, utilities, materials, theme-override;");

    const materialsCss = readFileSync(join(src, "styles/materials.css"), "utf8");
    const motionCss = readFileSync(join(src, "styles/motion.css"), "utf8");
    expect(materialsCss).not.toMatch(/\[data-theme=/);
    expect(motionCss).not.toMatch(/\[data-theme=/);
  });

  it("业务模块 src/modules 禁止对具体主题名做条件分支判断", () => {
    const moduleFiles = runtime.filter((f) => f.rel.startsWith("modules/"));
    const themeBranchRe = new RegExp(`\\btheme\\s*[!=]==?\\s*["'](?:${THEMES.join("|")})["']`);
    const offenders = moduleFiles.filter((f) => themeBranchRe.test(f.text));
    expect(offenders.map((f) => f.rel)).toEqual([]);
  });

  it("Tier C 皮肤注册与懒加载边界只在 src/theme/ 定义，src/modules 禁止直接引用具体主题皮肤包", () => {
    const nonThemeRuntime = runtime.filter((f) => !f.rel.startsWith("theme/"));
    const skinRegistryLeak = nonThemeRuntime.filter((f) =>
      /\bloadRuntime\s*:|THEME_PLUGINS\b/.test(f.text),
    );
    expect(skinRegistryLeak.map((f) => f.rel)).toEqual([]);

    const moduleFiles = runtime.filter((f) => f.rel.startsWith("modules/"));
    const moduleSkinOffenders = moduleFiles.filter(
      (f) =>
        importedModules(f.text).some(
          (imp) => /theme\/(?:skins|packs)\//.test(imp) || /theme\/runtime-loader/.test(imp),
        ) ||
        /\buseThemeStage\b/.test(f.text),
    );
    expect(moduleSkinOffenders.map((f) => f.rel)).toEqual([]);

    // 复杂主题运行时包（src/theme/packs/*）只能由 registry.ts 经动态 import() 加载，其他运行时文件禁止静态导入
    const packStaticImporters = runtime
      .filter((f) => f.rel !== "theme/registry.ts" && !f.rel.startsWith("theme/packs/"))
      .filter((f) => importedModules(f.text).some((imp) => /packs\//.test(imp)));
    expect(packStaticImporters.map((f) => f.rel)).toEqual([]);
  });

  it("AuroraShaderStage 仅消费 src/primitive/render DI 策略，禁止直接探测环境或内联 Worker/WebGL 分支", () => {
    const stageFile = runtime.find((f) => f.rel === "components/visual/AuroraShaderStage.tsx")?.text ?? "";
    expect(stageFile).not.toContain("supportsOffscreenWorker");
    expect(stageFile).not.toContain("transferControlToOffscreen");
    expect(stageFile).not.toContain("new Worker");
    expect(stageFile).not.toContain("AuroraWebGLRenderer");
  });

  it("轨 A 观测浮窗（壳与懒加载主体）是纯观测者：不引用 quality 治理或 render 写入接口，不反向触发降档", () => {
    const hudFiles = runtime.filter((f) => /^layout\/(PerfHud|PerfHudPanel)\.tsx$/.test(f.rel));
    expect(hudFiles.map((f) => f.rel).sort()).toEqual(["layout/PerfHud.tsx", "layout/PerfHudPanel.tsx"]);
    for (const hudFile of hudFiles) {
      expect(hudFile.text).not.toContain("./quality");
      expect(hudFile.text).not.toContain("restoreAutoTier");
      expect(hudFile.text).not.toContain("setManualTierOverride");
      expect(hudFile.text).not.toContain("setAutoDowngrade");
      expect(hudFile.text).not.toContain("setQualityRegulationActive");
    }
  });

  it("轨 A 浮窗主体只能经 PerfHud 壳动态 import() 懒加载，且壳在关闭态不静态引入面板代码", () => {
    const shell = runtime.find((f) => f.rel === "layout/PerfHud.tsx")?.text ?? "";
    expect(shell).toMatch(/import\("\.\/PerfHudPanel"\)/);
    expect(importedModules(shell)).not.toContain("./PerfHudPanel");
    const staticImporters = runtime
      .filter((f) => f.rel !== "layout/PerfHud.tsx")
      .filter((f) => importedModules(f.text).some((imp) => /PerfHudPanel$/.test(imp)));
    expect(staticImporters.map((f) => f.rel)).toEqual([]);
  });

  it("主题切换编排原语内聚在 src/primitive/theme/，禁止反向依赖业务/布局/设置/主题层且零硬编码色值", () => {
    const primitiveThemeFiles = runtime.filter((f) => f.rel.startsWith("primitive/theme/"));
    expect(primitiveThemeFiles.length).toBeGreaterThanOrEqual(4);
    const badImports = primitiveThemeFiles.filter((f) =>
      importedModules(f.text).some((imp) => /(?:^|\/)(modules|layout|settings|theme)\//.test(imp)),
    );
    expect(badImports.map((f) => f.rel)).toEqual([]);

    const hardcodedColors = primitiveThemeFiles.filter((f) =>
      /#[0-9a-fA-F]{3,8}\b|\brgba?\(\s*\d/.test(f.text.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, "")),
    );
    expect(hardcodedColors.map((f) => f.rel)).toEqual([]);
  });

  it("性能监控与降级内核内聚在 src/runtime/perf/，禁止反向依赖 src/modules/", () => {
    const perfFiles = runtime.filter((f) => f.rel.startsWith("runtime/perf/"));
    expect(perfFiles.length).toBeGreaterThanOrEqual(5);
    const offenders = perfFiles.filter((f) =>
      importedModules(f.text).some((imp) => /(?:^|\/)modules\//.test(imp)),
    );
    expect(offenders.map((f) => f.rel)).toEqual([]);
  });

  it("src/primitive/ 不得承载主机目录/收藏或导航记忆等业务领域模型（应落在 node-scope / app）", () => {
    // 语义规则：原语层顶层不得出现以 host- / nav- 命名的领域文件，也不允许路径字面量指向 /hosts/ /governance/ 业务路由。
    const domainFiles = runtime.filter((f) => /^primitive\/(host-|nav-)/.test(f.rel));
    expect(domainFiles.map((f) => f.rel), "primitive 顶层领域文件").toEqual([]);

    const routeLiteral = /["'`]\/(hosts|governance)(?:\/|["'`])/;
    const strip = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
    const leaks = runtime
      .filter((f) => f.rel.startsWith("primitive/") && !isTestOnly(f.rel) && routeLiteral.test(strip(f.text)))
      .map((f) => f.rel);
    expect(leaks, "primitive 内业务路由字面量").toEqual([]);
  });
});

describe("架构：Query Key 单一真相源", () => {
  it("业务模块与页面不得手写裸 queryKey 数组字面量（只能经 src/api/keys.ts 工厂）", () => {
    const bare = /queryKey\s*:\s*\[|\buse(?:Host|Domain|PagedDomain)Query\s*(?:<[^>]*>)?\(\s*\[/;
    const offenders = runtime.filter((f) => f.rel !== "api/keys.ts" && bare.test(f.text)).map((f) => f.rel);
    expect(offenders).toEqual([]);
  });

  it("业务模块与页面不得直接调用 invalidateQueries（写操作统一经 useActionMutation 精准失效）", () => {
    const allowed = new Set(["api/action-mutation.ts", "events/query-bridge.ts", "app/AppFrame.tsx", "app/ShellCommands.tsx", "modules/dashboard/use-dashboard-data.ts"]);
    const offenders = runtime
      .filter((f) => /\.(invalidateQueries|setQueryData|removeQueries|setQueriesData)\(/.test(f.text) && !allowed.has(f.rel))
      .map((f) => f.rel);
    expect(offenders).toEqual([]);
  });

  it("查询 Hook 不再隐式补 hub 前缀", () => {
    const hook = runtime.find((f) => f.rel === "api/use-domain-query.ts");
    expect(hook?.text).not.toMatch(/\[\s*"hub"\s*,\s*\.\.\./);
  });
});

describe("架构：统一本机存储原语", () => {
  const stripComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

  it("只有 src/primitive/storage/ 可以直接访问 localStorage", () => {
    const all = walk(src)
      .filter((f) => /\.tsx?$/.test(f))
      .map((f) => ({ rel: relative(src, f).replace(/\\/g, "/"), text: readFileSync(f, "utf8") }))
      .filter((f) => !isTestOnly(f.rel) && !f.rel.startsWith("primitive/storage/"));
    const offenders = all.filter((f) => /\blocalStorage\b/.test(stripComments(f.text))).map((f) => f.rel);
    expect(offenders).toEqual([]);
  });

  it("本机存储键名只在 src/primitive/storage/keys.ts 登记，且统一 aircli. 前缀", () => {
    const literal = /["'`](?:aircli|aircreach)\.[a-zA-Z]/;
    const offenders = runtime
      .filter((f) => !f.rel.startsWith("primitive/storage/") && literal.test(stripComments(f.text)))
      .map((f) => f.rel);
    expect(offenders).toEqual([]);
    const keys = runtime.find((f) => f.rel === "primitive/storage/keys.ts");
    expect(keys).toBeDefined();
    const declared = [...(keys?.text ?? "").matchAll(/"([a-z]+)\.[^"]*"/g)].map((m) => m[1]);
    expect(declared.length).toBeGreaterThan(0);
    expect(declared.filter((p) => p !== "aircli")).toEqual([]);
  });

  it("src/primitive/storage 与 src/runtime/form 不反向依赖业务层", () => {
    const offenders = runtime
      .filter((f) => f.rel.startsWith("primitive/storage/") || f.rel.startsWith("runtime/form/"))
      .filter((f) => importedModules(f.text).some((imp) => /(?:^|\/)(modules|settings|app|layout|api)\//.test(imp)));
    expect(offenders.map((f) => f.rel)).toEqual([]);
  });
});

describe("架构：跨模块只经 public.ts 边界引用", () => {
  const MODULE_ENTRY = /^(public|manifest|settings)$/;
  const resolveImport = (fromRel: string, spec: string): string | null => {
    if (!spec.startsWith(".")) return null;
    const parts = fromRel.split("/").slice(0, -1);
    for (const seg of spec.split("/")) {
      if (seg === "." || seg === "") continue;
      if (seg === "..") parts.pop();
      else parts.push(seg);
    }
    return parts.join("/").replace(/\.(tsx?|jsx?)$/, "");
  };
  const specifiers = (text: string): string[] => {
    const out: string[] = [];
    const re = /(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) if (m[1]) out.push(m[1]);
    return out;
  };
  const moduleFiles = runtime.filter((f) => /^modules\/[^/]+\//.test(f.rel));

  it("模块之间（含 registry 以外的装配外模块）只能引用对方的 public / manifest / settings 或共享的 module-manifest", () => {
    const offenders: string[] = [];
    for (const f of moduleFiles) {
      const own = f.rel.split("/")[1];
      for (const spec of specifiers(f.text)) {
        const target = resolveImport(f.rel, spec);
        const tm = target ? /^modules\/([^/]+)(?:\/(.*))?$/.exec(target) : null;
        if (!tm || tm[1] === own) continue;
        const sub = tm[2];
        if (sub === undefined || MODULE_ENTRY.test(sub) || target === "modules/module-manifest") continue;
        offenders.push(`${f.rel} -> ${target}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("public.ts 只做转发导出，且不反向依赖 app / routing / layout", () => {
    const publics = runtime.filter((f) => /^modules\/[^/]+\/public\.ts$/.test(f.rel));
    expect(publics.length).toBeGreaterThanOrEqual(10);
    const bad = publics.filter(
      (f) =>
        importedModules(f.text).some((imp) => /\.\.\/\.\.\/(app|routing|layout)\//.test(imp)) ||
        f.text
          .replace(/\/\*[\s\S]*?\*\//g, "")
          .split("\n")
          .some((l) => l.trim() !== "" && !/^(?:export\b|type\b|\/\/|[A-Za-z_$][\w$]*,?$|\}\s*from\b)/.test(l.trim())),
    );
    expect(bad.map((f) => f.rel)).toEqual([]);
  });

  it("public.ts 之间不存在循环引用", () => {
    const publics = runtime.filter((f) => /^modules\/[^/]+\/public\.ts$/.test(f.rel));
    const graph = new Map<string, string[]>();
    for (const f of publics) {
      graph.set(
        f.rel,
        importedModules(f.text)
          .map((spec) => resolveImport(f.rel, spec))
          .filter((t): t is string => Boolean(t))
          .map((t) => t + ".ts")
          .filter((t) => publics.some((p) => p.rel === t)),
      );
    }
    const cycles: string[] = [];
    const visit = (n: string, stack: string[]) => {
      if (stack.includes(n)) {
        cycles.push([...stack.slice(stack.indexOf(n)), n].join(" -> "));
        return;
      }
      for (const next of graph.get(n) ?? []) visit(next, [...stack, n]);
    };
    for (const n of graph.keys()) visit(n, []);
    expect(cycles).toEqual([]);
  });

  it("全量模块依赖图无任何双向循环依赖（不仅限于 public.ts）", () => {
    const modGraph = new Map<string, Set<string>>();
    for (const f of runtime) {
      const m = /^modules\/([^/]+)\//.exec(f.rel);
      if (!m?.[1]) continue;
      const from = m[1];
      let deps = modGraph.get(from);
      if (!deps) {
        deps = new Set<string>();
        modGraph.set(from, deps);
      }
      for (const spec of importedModules(f.text)) {
        const resolved = resolveImport(f.rel, spec);
        if (!resolved) continue;
        const tm = /^modules\/([^/]+)(?:\/|$)/.exec(resolved);
        if (tm?.[1] && tm[1] !== from) deps.add(tm[1]);
      }
    }
    const cycles: string[] = [];
    const seen = new Set<string>();
    const visit = (n: string, stack: string[]) => {
      if (stack.includes(n)) {
        const cyc = [...stack.slice(stack.indexOf(n)), n].join(" -> ");
        if (!seen.has(cyc)) {
          seen.add(cyc);
          cycles.push(cyc);
        }
        return;
      }
      for (const next of modGraph.get(n) ?? []) visit(next, [...stack, n]);
    };
    for (const n of modGraph.keys()) visit(n, []);
    expect(cycles).toEqual([]);
  });
});


describe("架构：全量 src/ 依赖图无循环（Tarjan SCC === 0）", () => {
  const fileSet = new Set(runtime.map((f) => f.rel));

  const resolveFile = (fromRel: string, spec: string): string | null => {
    if (!spec.startsWith(".")) return null;
    const parts = fromRel.split("/").slice(0, -1);
    for (const seg of spec.split("/")) {
      if (seg === "." || seg === "") continue;
      if (seg === "..") parts.pop();
      else parts.push(seg);
    }
    const base = parts.join("/");
    const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`];
    for (const c of candidates) {
      if (fileSet.has(c)) return c;
    }
    return null;
  };

  const buildGraphs = () => {
    const runtimeStatic = new Map<string, Set<string>>();
    const allStatic = new Map<string, Set<string>>();
    const runtimeWithDynamic = new Map<string, Set<string>>();

    for (const f of runtime) {
      const rt = new Set<string>();
      const all = new Set<string>();
      const rtDyn = new Set<string>();
      runtimeStatic.set(f.rel, rt);
      allStatic.set(f.rel, all);
      runtimeWithDynamic.set(f.rel, rtDyn);

      const sf = parseSourceFile(f.rel, f.text, false);
      const visit = (node: ts.Node) => {
        if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
          const target = resolveFile(f.rel, node.moduleSpecifier.text);
          if (target) {
            all.add(target);
            const clause = node.importClause;
            const isTypeOnly =
              clause !== undefined &&
              (clause.isTypeOnly ||
                (!clause.name &&
                  clause.namedBindings !== undefined &&
                  ts.isNamedImports(clause.namedBindings) &&
                  clause.namedBindings.elements.length > 0 &&
                  clause.namedBindings.elements.every((e) => e.isTypeOnly)));
            if (!isTypeOnly) {
              rt.add(target);
              rtDyn.add(target);
            }
          }
        } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
          const target = resolveFile(f.rel, node.moduleSpecifier.text);
          if (target) {
            all.add(target);
            const isTypeOnly =
              node.isTypeOnly ||
              (node.exportClause !== undefined &&
                ts.isNamedExports(node.exportClause) &&
                node.exportClause.elements.length > 0 &&
                node.exportClause.elements.every((e) => e.isTypeOnly));
            if (!isTypeOnly) {
              rt.add(target);
              rtDyn.add(target);
            }
          }
        } else if (
          ts.isCallExpression(node) &&
          node.expression.kind === ts.SyntaxKind.ImportKeyword &&
          node.arguments.length === 1 &&
          node.arguments[0] &&
          ts.isStringLiteral(node.arguments[0])
        ) {
          const target = resolveFile(f.rel, node.arguments[0].text);
          if (target) rtDyn.add(target);
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }

    return { runtimeStatic, allStatic, runtimeWithDynamic };
  };

  const tarjanSCC = (adj: Map<string, Set<string>>): string[][] => {
    let idx = 0;
    const indices = new Map<string, number>();
    const lowlink = new Map<string, number>();
    const onStack = new Set<string>();
    const stack: string[] = [];
    const sccs: string[][] = [];

    const strongconnect = (v: string) => {
      indices.set(v, idx);
      lowlink.set(v, idx);
      idx++;
      stack.push(v);
      onStack.add(v);

      for (const w of adj.get(v) ?? []) {
        if (!indices.has(w)) {
          strongconnect(w);
          lowlink.set(v, Math.min(lowlink.get(v) ?? 0, lowlink.get(w) ?? 0));
        } else if (onStack.has(w)) {
          lowlink.set(v, Math.min(lowlink.get(v) ?? 0, indices.get(w) ?? 0));
        }
      }

      if (lowlink.get(v) === indices.get(v)) {
        const comp: string[] = [];
        for (;;) {
          const w = stack.pop();
          if (w === undefined) break;
          onStack.delete(w);
          comp.push(w);
          if (w === v) break;
        }
        if (comp.length > 1 || adj.get(v)?.has(v)) {
          sccs.push(comp.sort());
        }
      }
    };

    for (const v of [...adj.keys()].sort()) {
      if (!indices.has(v)) strongconnect(v);
    }
    return sccs;
  };

  const formatCycle = (comp: string[], adj: Map<string, Set<string>>): string => {
    const set = new Set(comp);
    const start = comp[0];
    if (!start) return "";
    // BFS 找从 start 出发回到 start 的最短环路径，便于直接定位
    const parent = new Map<string, string>();
    const queue: string[] = [start];
    let hit: string | null = null;
    while (queue.length > 0 && hit === null) {
      const cur = queue.shift();
      if (!cur) break;
      for (const next of adj.get(cur) ?? []) {
        if (!set.has(next)) continue;
        if (next === start) {
          hit = cur;
          break;
        }
        if (!parent.has(next) && next !== start) {
          parent.set(next, cur);
          queue.push(next);
        }
      }
    }
    const path: string[] = [start];
    if (hit !== null) {
      const rev: string[] = [];
      let cur: string | undefined = hit;
      while (cur && cur !== start) {
        rev.push(cur);
        cur = parent.get(cur);
      }
      path.push(...rev.reverse(), start);
    }
    return `SCC(${comp.length}): ${path.join(" -> ")} | members=[${comp.join(", ")}]`;
  };

  it("全量 src/ 非测试源文件（含静态运行时边、import type 边及动态 import 边）Tarjan SCC 严格为 0", () => {
    const { runtimeStatic, allStatic, runtimeWithDynamic } = buildGraphs();
    const rtReport = tarjanSCC(runtimeStatic).map((c) => `[runtime] ${formatCycle(c, runtimeStatic)}`);
    const allReport = tarjanSCC(allStatic).map((c) => `[all-static] ${formatCycle(c, allStatic)}`);
    const dynReport = tarjanSCC(runtimeWithDynamic).map((c) => `[runtime+dynamic] ${formatCycle(c, runtimeWithDynamic)}`);
    expect([...rtReport, ...allReport, ...dynReport]).toEqual([]);
  });
});

describe("架构：命令面板按需加载与命令总线", () => {
  it("根壳不静态导入 CommandPalette，只经动态 import 按需加载", () => {
    const frame = runtime.find((f) => f.rel === "app/AppFrame.tsx");
    expect(frame).toBeDefined();
    expect(frame?.text).not.toMatch(/import\s+\{[^}]*CommandPalette[^}]*\}\s+from/);
    expect(frame?.text).toMatch(/import\(\s*["'][^"']*\/CommandPalette["']\s*\)/);
  });

  it("命令总线挂在应用 Provider 组合处，壳命令经总线登记", () => {
    const providers = runtime.find((f) => f.rel === "app/AppProviders.tsx");
    expect(providers?.text).toContain("<CommandBusProvider>");
    const shellCmds = runtime.find((f) => f.rel === "app/ShellCommands.tsx");
    expect(shellCmds?.text).toMatch(/useRegisterCommands\(\s*["']shell["']/);
    const frame = runtime.find((f) => f.rel === "app/AppFrame.tsx");
    expect(frame?.text).toContain("useRegisteredCommands()");
  });

  it("src/runtime/command-bus 不反向依赖业务层与组件层", () => {
    const offenders = runtime
      .filter((f) => f.rel.startsWith("runtime/command-bus/"))
      .filter((f) => importedModules(f.text).some((imp) => /(?:^|\/)(modules|settings|app|layout|api|components)\//.test(imp)));
    expect(offenders.map((f) => f.rel)).toEqual([]);
  });

  it("应用装配点不以静态值导入方式引入各域数据源实现（只允许 type 导入或动态 import）", () => {
    const sources = runtime.find((f) => f.rel === "app/sources.ts");
    const statics = [...(sources?.text ?? "").matchAll(/^import\s+(?!type\b)[^;]*?from\s+["'](\.\.\/modules\/[^"']+)["']/gm)].map((m) => m[1]);
    expect(statics).toEqual([]);
  });
});

describe("架构：严格单向分层（零白名单有向分层矩阵）与公开/鉴权 Provider 边界", () => {
  /**
   * 全仓顶层目录允许的跨层依赖矩阵（零文件级白名单豁免）：
   * - 底层原语：contract / brand / primitive（零 theme/i18n/components/layout/api 依赖）
   * - 传输与数据：control / node-scope / api（零 components/i18n 依赖）/ access（零 layout/components 依赖）/ events
   * - 外观与交互：theme / motion / i18n / components（零 layout/modules/app 依赖）/ layout（零 modules/app 依赖）/ session / settings
   * - 业务与装配：modules / app / routing / (root)
   */
  const LAYER_ALLOWED_DEPS: Readonly<Record<string, readonly string[]>> = {
    contract: [],
    primitive: [],
    control: ["contract", "primitive"],
    brand: ["primitive"],
    "node-scope": ["primitive"],
    runtime: ["primitive"],
    settings: ["contract", "control", "primitive"],
    api: ["contract", "control", "node-scope", "primitive"],
    theme: ["primitive", "runtime", "settings"],
    i18n: ["contract", "primitive", "runtime", "settings"],
    motion: ["primitive", "settings", "theme"],
    access: ["contract", "control", "i18n", "primitive"],
    events: ["api", "control"],
    navigation: ["primitive"],
    components: ["primitive", "runtime"],
    session: ["control", "navigation"],
    "domain-ui": ["access", "api", "components", "contract", "control", "events", "i18n", "navigation", "node-scope", "primitive", "runtime", "session", "settings", "theme"],
    ports: ["access", "api", "control", "i18n", "node-scope", "primitive", "session", "settings"],
    layout: ["access", "api", "brand", "components", "contract", "domain-ui", "events", "i18n", "motion", "navigation", "node-scope", "primitive", "runtime", "settings", "theme"],
    modules: ["access", "api", "brand", "components", "contract", "control", "domain-ui", "events", "i18n", "layout", "motion", "navigation", "node-scope", "ports", "primitive", "runtime", "session", "settings", "theme"],
    app: ["access", "api", "brand", "components", "contract", "control", "domain-ui", "events", "i18n", "layout", "modules", "motion", "navigation", "node-scope", "ports", "primitive", "runtime", "session", "settings", "theme"],
    routing: ["app", "brand", "modules", "navigation", "primitive", "runtime", "session"],
    "(root)": ["app", "routing"],
  };

  const fileSet = new Set(runtime.map((f) => f.rel));
  const resolveFile = (fromRel: string, spec: string): string | null => {
    if (!spec.startsWith(".")) return null;
    const parts = fromRel.split("/").slice(0, -1);
    for (const seg of spec.split("/")) {
      if (seg === "." || seg === "") continue;
      if (seg === "..") parts.pop();
      else parts.push(seg);
    }
    const base = parts.join("/");
    for (const c of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) {
      if (fileSet.has(c)) return c;
    }
    return null;
  };
  const layerOf = (rel: string): string => (rel.includes("/") ? rel.split("/")[0] ?? "(root)" : "(root)");

  it("全量 src/ 非测试文件每条跨层 import 严格遵守零白名单有向分层矩阵", () => {
    const violations: string[] = [];
    const unknownLayers = new Set<string>();
    for (const f of runtime) {
      if (f.rel.startsWith("testing/")) continue;
      const fromLayer = layerOf(f.rel);
      const allowed = LAYER_ALLOWED_DEPS[fromLayer];
      if (!allowed) {
        unknownLayers.add(fromLayer);
        continue;
      }
      const allowedSet = new Set(allowed);
      const sf = parseSourceFile(f.rel, f.text, false);
      const checkSpec = (spec: string) => {
        const target = resolveFile(f.rel, spec);
        if (!target) return;
        const toLayer = layerOf(target);
        if (toLayer === fromLayer) return;
        if (!allowedSet.has(toLayer)) {
          violations.push(`${f.rel} (${fromLayer}) -> ${target} (${toLayer})`);
        }
      };
      const visit = (node: ts.Node) => {
        if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) checkSpec(node.moduleSpecifier.text);
        else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) checkSpec(node.moduleSpecifier.text);
        else if (
          ts.isCallExpression(node) &&
          node.expression.kind === ts.SyntaxKind.ImportKeyword &&
          node.arguments[0] &&
          ts.isStringLiteral(node.arguments[0])
        ) {
          checkSpec(node.arguments[0].text);
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    expect([...unknownLayers]).toEqual([]);
    expect(violations).toEqual([]);
  });

  it("全局 AppProviders 严禁挂载任何触发已认证请求的同步器，全部收口到 /_shell 的 AuthenticatedProviders", () => {
    const providers = runtime.find((f) => f.rel === "app/AppProviders.tsx")?.text ?? "";
    expect(providers).toContain("sync={false}");
    for (const forbidden of ["AccessProvider", "InboxProvider", "TemplateNoticeProvider", "EventQueryBridge", "SettingsSync"]) {
      expect(providers, `AppProviders 不得包含 ${forbidden}`).not.toContain(forbidden);
    }

    const authProviders = runtime.find((f) => f.rel === "app/AuthenticatedProviders.tsx")?.text ?? "";
    for (const required of ["SettingsSync", "AccessProvider", "TemplateNoticeProvider", "InboxProvider", "EventQueryBridge"]) {
      expect(authProviders, `AuthenticatedProviders 必须收口 ${required}`).toContain(required);
    }

    const shellRoute = runtime.find((f) => f.rel === "routing/routes/_shell.tsx")?.text ?? "";
    expect(shellRoute).toContain("<AuthenticatedProviders>");
  });
});

describe("架构：契约级 internal 操作守卫", () => {
  const internalOps = Object.entries(ops)
    .filter(([, meta]) => meta.mode === "internal")
    .map(([op]) => op);

  it("运行时代码（除 contract.ts 与 contract/catalog/* 外）绝不调用或引用任何 internal 类 op", () => {
    expect(internalOps.length).toBeGreaterThan(0);
    const pattern = new RegExp(`["'](${internalOps.map((op) => op.replace(/\./g, "\\.")).join("|")})["']`);
    const offenders = runtime
      .filter((f) => f.rel !== "contract/contract.ts" && !f.rel.startsWith("contract/catalog/"))
      .flatMap((f) => {
        const m = pattern.exec(f.text);
        return m ? [`${f.rel}: ${m[1]}`] : [];
      });
    expect(offenders).toEqual([]);
  });

  it("测试权限快照（createTestFactSource / verdict）不把任何 internal 类 op 标为允许", () => {
    const testFiles = walk(src)
      .filter((f) => /\.tsx?$/.test(f))
      .map((f) => ({ rel: relative(src, f).replace(/\\/g, "/"), text: readFileSync(f, "utf8") }))
      .filter((f) => isTestOnly(f.rel) && f.rel !== "architecture.test.ts");
    const internalSet = new Set(internalOps);
    const offenders: string[] = [];
    for (const f of testFiles) {
      if (!f.text.includes("createTestFactSource") && !f.text.includes("verdict(")) continue;
      // 审计日志用例里的历史记录 op 名不是权限快照，排除 audit 模块的样本数据
      if (f.rel.startsWith("modules/audit/")) continue;
      for (const m of f.text.matchAll(/["']([a-z][a-z0-9_.-]+)["']/g)) {
        if (m[1] && internalSet.has(m[1])) {
          offenders.push(`${f.rel}: ${m[1]}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe("架构：加载态原语边界守卫（BrandLoader / Skeleton）", () => {
  it("BrandLoader 严禁用于卡片、列表、表格或常规业务详情页，只允许出现在启动门控与未知目标路由切换", () => {
    const allowed = new Set([
      "brand/BrandLoader.tsx",
      "brand/index.ts",
      "app/ContractGate.tsx",
      "routing/RouterHost.tsx",
      "modules/overview/OverviewPage.tsx",
    ]);
    const offenders = runtime
      .filter((f) => !allowed.has(f.rel) && /\bBrandLoader\b/.test(f.text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")))
      .map((f) => f.rel);
    expect(offenders).toEqual([]);
  });

  it("零向后兼容：全仓不存在已废弃的 OrbitalLoader / BrandBootStage / SparkSpinner 或旧 primitive/loading/Skeleton", () => {
    const offenders = runtime
      .filter((f) => /\b(?:OrbitalLoader|BrandBootStage|SparkSpinner)\b|primitive\/loading\/Skeleton/.test(f.text))
      .map((f) => f.rel);
    expect(offenders).toEqual([]);
  });
});

describe("架构：禁止跨模块穿透 useSources() 后门", () => {
  const OWNER_BY_SOURCE: Readonly<Record<string, string>> = {
    alertDelivery: "alert-delivery",
    backups: "backups",
    audit: "audit",
    certs: "certificates",
    gateway: "sites",
    hostGroups: "host-groups",
    hostUsers: "host-users",
    sshKeys: "host-users",
    sshd: "host-users",
    identity: "identity",
    template: "identity",
    discovery: "discovery",
    serviceAlerts: "service-alerts",
    fleet: "fleet",
    syncRestore: "sync-restore",
    notifications: "notifications",
    runtimes: "runtimes",
    services: "services",
    system: "system",
  };

  /**
   * 用 TypeScript AST 找出一个文件里对 useSources() 结果的全部字段读取，覆盖：
   * - 直接读取：useSources().foo、useSources()["foo"]、useSources()?.foo
   * - 解构：const { foo, bar: b, ...rest } = useSources()（含默认值、嵌套不涉及）
   * - 别名：const s = useSources(); s.foo / s["foo"] / const { foo } = s / const t = s; t.foo / s = useSources()
   * - 导入别名与命名空间导入：import { useSources as u }、import * as ctx; ctx.useSources()
   * 无法静态判定字段的整体逃逸（把 useSources() 作为参数传递、放进数组/对象、动态下标）记为 <escape>，在模块内一律视为违规。
   */
  function sourceReads(rel: string, text: string): { field: string; line: number }[] {
    if (!text.includes("useSources")) return [];
    const sf = parseSourceFile(rel, text, true);
    const hookNames = new Set<string>();
    const namespaces = new Set<string>();
    for (const st of sf.statements) {
      if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier) || !/\/(?:ports|sources-context)$/.test(st.moduleSpecifier.text)) continue;
      const nb = st.importClause?.namedBindings;
      if (nb && ts.isNamedImports(nb)) {
        for (const el of nb.elements) if ((el.propertyName ?? el.name).text === "useSources") hookNames.add(el.name.text);
      } else if (nb && ts.isNamespaceImport(nb)) namespaces.add(nb.name.text);
    }
    if (hookNames.size === 0 && namespaces.size === 0) return [];

    const unwrap = (n: ts.Node): ts.Node => {
      let cur = n;
      while (ts.isParenthesizedExpression(cur) || ts.isAsExpression(cur) || ts.isNonNullExpression(cur) || ts.isSatisfiesExpression(cur)) cur = cur.expression;
      return cur;
    };
    const isHookCall = (n: ts.Node): boolean => {
      const e = unwrap(n);
      if (!ts.isCallExpression(e)) return false;
      const callee = unwrap(e.expression);
      if (ts.isIdentifier(callee)) return hookNames.has(callee.text);
      return ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression) && namespaces.has(callee.expression.text) && callee.name.text === "useSources";
    };

    // 收集持有 useSources() 结果的变量别名（不动点迭代，覆盖别名的别名）
    const aliases = new Set<string>();
    const isAliasRef = (n: ts.Node): boolean => {
      const e = unwrap(n);
      return ts.isIdentifier(e) && aliases.has(e.text);
    };
    const isSourcesValue = (n: ts.Node): boolean => isHookCall(n) || isAliasRef(n);
    let changed = true;
    while (changed) {
      changed = false;
      const visit = (n: ts.Node) => {
        if (ts.isVariableDeclaration(n) && n.initializer && isSourcesValue(n.initializer) && ts.isIdentifier(n.name) && !aliases.has(n.name.text)) {
          aliases.add(n.name.text);
          changed = true;
        }
        if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken && isSourcesValue(n.right) && ts.isIdentifier(n.left) && !aliases.has(n.left.text)) {
          aliases.add(n.left.text);
          changed = true;
        }
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }

    const reads: { field: string; line: number }[] = [];
    const lineOf = (n: ts.Node) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
    const record = (field: string, n: ts.Node) => reads.push({ field, line: lineOf(n) });
    const bindingName = (p: ts.BindingElement): string | null => {
      const key = p.propertyName ?? p.name;
      if (ts.isIdentifier(key) || ts.isStringLiteral(key)) return key.text;
      return null;
    };

    /** 处理一次“拿到 sources 对象”的表达式：根据它被怎样使用记录字段读取 */
    const consume = (value: ts.Node) => {
      let parent: ts.Node = value.parent;
      let current: ts.Node = value;
      while (parent && (ts.isParenthesizedExpression(parent) || ts.isAsExpression(parent) || ts.isNonNullExpression(parent) || ts.isSatisfiesExpression(parent))) {
        current = parent;
        parent = parent.parent;
      }
      void current;
      if (ts.isPropertyAccessExpression(parent) && unwrap(parent.expression) === unwrap(value)) return record(parent.name.text, value);
      if (ts.isElementAccessExpression(parent) && unwrap(parent.expression) === unwrap(value)) {
        const arg = unwrap(parent.argumentExpression);
        if (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) return record(arg.text, value);
        return record("<escape>", value);
      }
      if (ts.isVariableDeclaration(parent) && parent.initializer && unwrap(parent.initializer) === unwrap(value)) {
        if (ts.isIdentifier(parent.name)) return; // 别名本身，后续使用时再记录
        if (ts.isObjectBindingPattern(parent.name)) {
          for (const el of parent.name.elements) {
            if (el.dotDotDotToken) {
              if (ts.isIdentifier(el.name)) aliases.add(el.name.text);
              continue;
            }
            const key = bindingName(el);
            record(key ?? "<escape>", el);
          }
          return;
        }
        return record("<escape>", value);
      }
      if (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken && unwrap(parent.right) === unwrap(value)) {
        if (ts.isIdentifier(parent.left)) return;
        return record("<escape>", value);
      }
      record("<escape>", value);
    };

    // rest 解构出的别名需要再跑一次别名传播
    const collectRest = () => {
      let again = true;
      while (again) {
        again = false;
        const visit = (n: ts.Node) => {
          if (ts.isVariableDeclaration(n) && n.initializer && isAliasRef(n.initializer) && ts.isIdentifier(n.name) && !aliases.has(n.name.text)) {
            aliases.add(n.name.text);
            again = true;
          }
          ts.forEachChild(n, visit);
        };
        visit(sf);
      }
    };

    const scan = () => {
      reads.length = 0;
      const visit = (n: ts.Node) => {
        if (isHookCall(n)) consume(n);
        else if (ts.isIdentifier(n) && aliases.has(n.text)) {
          const p = n.parent;
          const declared = (ts.isVariableDeclaration(p) && p.name === n) || (ts.isBindingElement(p) && p.name === n) || (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.EqualsToken && p.left === n);
          if (!declared) consume(n);
        }
        ts.forEachChild(n, visit);
      };
      visit(sf);
    };
    scan();
    const before = aliases.size;
    collectRest();
    if (aliases.size !== before) scan();
    return reads;
  }

  it("src/modules/<A> 只能读取自己拥有的 AppSources 字段，跨模块协作必须经对方模块 public.ts 导出的数据源 hook", () => {
    const offenders: string[] = [];
    for (const f of runtime) {
      const m = /^modules\/([^/]+)\//.exec(f.rel);
      if (!m) continue;
      const mod = m[1];
      for (const hit of sourceReads(f.rel, f.text)) {
        if (hit.field === "<escape>") {
          offenders.push(f.rel + ":" + hit.line + ": useSources() 结果整体逃逸，无法静态判定读取的字段");
          continue;
        }
        const owner = OWNER_BY_SOURCE[hit.field];
        if (owner && owner !== mod) offenders.push(f.rel + ":" + hit.line + ": useSources() -> " + hit.field + " (owned by " + owner + ")");
      }
    }
    expect(offenders).toEqual([]);
  });

  it("守卫能识别解构、别名、别名的别名、字符串下标、导入别名与命名空间导入写法", () => {
    const imp = 'import { useSources } from "../../ports";\n';
    const fields = (code: string) => sourceReads("modules/services/X.tsx", imp + code).map((r) => r.field);
    expect(fields("const a = useSources().audit;")).toEqual(["audit"]);
    expect(fields("const { audit } = useSources();")).toEqual(["audit"]);
    expect(fields("const { audit: a, nodes: n } = useSources();")).toEqual(["audit", "nodes"]);
    expect(fields("const s = useSources();\nconst x = s.audit;")).toEqual(["audit"]);
    expect(fields("const s = useSources();\nconst { audit } = s;")).toEqual(["audit"]);
    expect(fields("const s = useSources();\nconst t = s;\nconst x = t.audit;")).toEqual(["audit"]);
    expect(fields('const s = useSources();\nconst x = s["audit"];')).toEqual(["audit"]);
    expect(fields("const a = useSources()?.audit;")).toEqual(["audit"]);
    expect(fields("let s;\ns = useSources();\nconst x = s.audit;")).toEqual(["audit"]);
    expect(fields("const { services, ...rest } = useSources();\nconst x = rest.audit;")).toEqual(["services", "audit"]);
    expect(fields("const f = (s: unknown) => s;\nconst x = f(useSources());")).toEqual(["<escape>"]);
    expect(sourceReads("modules/services/X.tsx", 'import { useSources as u } from "../../ports";\nconst { audit } = u();').map((r) => r.field)).toEqual(["audit"]);
    expect(sourceReads("modules/services/X.tsx", 'import * as ctx from "../../ports";\nconst { audit } = ctx.useSources();').map((r) => r.field)).toEqual(["audit"]);
    // 同名局部变量不是别名时不误报
    expect(fields("const s = { audit: 1 };\nconst x = s.audit;")).toEqual([]);
  });
});

describe("架构：业务模块的查询统一经 src/api", () => {
  it("src/modules 非测试文件禁止直接从 @tanstack/react-query 导入 useQuery（统一用 src/api 的 useDomainQuery / useHostQuery）", () => {
    const importsUseQuery = (text: string) =>
      [...text.matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+["']@tanstack\/react-query["']/g)].some((m) =>
        (m[1] ?? "").split(",").some((n) => /^(?:type\s+)?useQuery(?:\s+as\s+\w+)?$/.test(n.trim())),
      );
    const moduleFiles = runtime.filter((f) => f.rel.startsWith("modules/"));
    expect(moduleFiles.length).toBeGreaterThan(0);
    expect(moduleFiles.filter((f) => importsUseQuery(f.text)).map((f) => f.rel)).toEqual([]);
    // 反向用例：守卫本身能识别直接导入
    expect(importsUseQuery('import { useQuery } from "@tanstack/react-query";')).toBe(true);
    expect(importsUseQuery('import { useQueryClient, useQuery as q } from "@tanstack/react-query";')).toBe(true);
    expect(importsUseQuery('import { useQueryClient } from "@tanstack/react-query";')).toBe(false);
  });
});

describe("架构：契约泛型传输层与零手写 Wire* 守卫", () => {
  it("生产代码禁止手写 interface Wire* / type Wire*（直接使用 src/contract/contract.ts 生成类型或 OpResults[K] 推导）", () => {
    const hasWireDecl = (text: string) => /\b(?:interface|type)\s+Wire\w*\b/.test(text);
    const offenders = runtime.filter((f) => hasWireDecl(f.text)).map((f) => f.rel);
    expect(offenders).toEqual([]);
    // 反向用例
    expect(hasWireDecl("interface WireInfo { name: string }")).toBe(true);
    expect(hasWireDecl("type WireStatus = { ok: boolean }")).toBe(true);
    expect(hasWireDecl("export const toWireMonitor = () => ({})")).toBe(false);
  });

  it("src/modules 生产代码禁止使用 as unknown as 绕过契约与类型检查", () => {
    const hasDoubleCast = (text: string) => /\bas\s+unknown\s+as\b/.test(text);
    const offenders = runtime.filter((f) => f.rel.startsWith("modules/") && hasDoubleCast(f.text)).map((f) => f.rel);
    expect(offenders).toEqual([]);
    expect(hasDoubleCast("const x = y as unknown as Foo;")).toBe(true);
  });
});

describe("架构：Motion 动画不得写入 CSS translate 属性（Tailwind v4 的 translate-* 定位工具类编译为 translate 属性，行内 translate 会覆盖居中定位）", () => {
  const MOTION_PACKAGES = /^motion(\/|$)|^framer-motion(\/|$)/;
  const ANIMATION_ATTRS = new Set(["initial", "animate", "exit", "variants", "style", "whileHover", "whileTap", "whileFocus", "whileDrag", "whileInView"]);

  /**
   * 用 TypeScript AST 找出 Motion 元素上传入的 CSS translate 属性写入，覆盖：
   * - 导入形态：import * as m / Motion、import { motion, m }、别名 import { motion as M }
   * - 元素形态：<m.div>、<motion.div>、<M.div>
   * - 取值形态：initial/animate/exit/variants/style 等属性里的对象字面量（含三元、&& 、括号、as 包裹）、同文件常量引用、展开同文件常量
   * - 键名形态：translate: …、"translate": …
   * 位移入场动画应写 x / y（走 transform），与 Tailwind 定位用的 translate 属性正交。
   */
  function motionTranslateWrites(rel: string, text: string): { line: number; tag: string }[] {
    if (!text.includes("translate")) return [];
    const sf = parseSourceFile(rel, text, true);
    const namespaces = new Set<string>();
    const components = new Set<string>();
    for (const st of sf.statements) {
      if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier) || !MOTION_PACKAGES.test(st.moduleSpecifier.text)) continue;
      const nb = st.importClause?.namedBindings;
      if (nb && ts.isNamespaceImport(nb)) namespaces.add(nb.name.text);
      else if (nb && ts.isNamedImports(nb)) {
        for (const el of nb.elements) {
          const orig = (el.propertyName ?? el.name).text;
          if (orig === "motion" || orig === "m") components.add(el.name.text);
        }
      }
    }
    if (namespaces.size === 0 && components.size === 0) return [];

    const consts = new Map<string, ts.Expression>();
    const collectConsts = (n: ts.Node) => {
      if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) consts.set(n.name.text, n.initializer);
      ts.forEachChild(n, collectConsts);
    };
    collectConsts(sf);

    const unwrap = (e: ts.Expression): ts.Expression => {
      let cur = e;
      while (ts.isParenthesizedExpression(cur) || ts.isAsExpression(cur) || ts.isSatisfiesExpression(cur) || ts.isNonNullExpression(cur)) cur = cur.expression;
      return cur;
    };
    const writesTranslate = (expr: ts.Expression, seen: Set<string>): boolean => {
      const e = unwrap(expr);
      if (ts.isIdentifier(e)) {
        if (seen.has(e.text)) return false;
        const init = consts.get(e.text);
        if (!init) return false;
        seen.add(e.text);
        return writesTranslate(init, seen);
      }
      if (ts.isConditionalExpression(e)) return writesTranslate(e.whenTrue, seen) || writesTranslate(e.whenFalse, seen);
      if (ts.isBinaryExpression(e)) return writesTranslate(e.left, seen) || writesTranslate(e.right, seen);
      if (ts.isArrayLiteralExpression(e)) return e.elements.some((el) => writesTranslate(el, seen));
      if (ts.isObjectLiteralExpression(e)) {
        return e.properties.some((p) => {
          if (ts.isSpreadAssignment(p)) return writesTranslate(p.expression, seen);
          if (!ts.isPropertyAssignment(p) && !ts.isShorthandPropertyAssignment(p)) return false;
          const name = p.name;
          const key = ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : undefined;
          if (key === "translate") return true;
          return ts.isPropertyAssignment(p) && writesTranslate(p.initializer, seen);
        });
      }
      return false;
    };

    const out: { line: number; tag: string }[] = [];
    const visit = (n: ts.Node) => {
      if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
        const tag = n.tagName;
        const isMotion =
          (ts.isIdentifier(tag) && components.has(tag.text)) ||
          (ts.isPropertyAccessExpression(tag) && ts.isIdentifier(tag.expression) && (namespaces.has(tag.expression.text) || components.has(tag.expression.text)));
        if (isMotion) {
          for (const attr of n.attributes.properties) {
            if (!ts.isJsxAttribute(attr) || !ts.isIdentifier(attr.name) || !ANIMATION_ATTRS.has(attr.name.text)) continue;
            const init = attr.initializer;
            if (init && ts.isJsxExpression(init) && init.expression && writesTranslate(init.expression, new Set())) {
              out.push({ line: sf.getLineAndCharacterOfPosition(attr.getStart(sf)).line + 1, tag: tag.getText(sf) });
            }
          }
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
    return out;
  }

  it("src/ 运行时代码里的 Motion 元素不在动画目标或 style 中写 translate", () => {
    const offenders = runtime.flatMap((f) => motionTranslateWrites(f.rel, f.text).map((o) => f.rel + ":" + o.line + " <" + o.tag + ">"));
    expect(offenders).toEqual([]);
  });

  it("反向验证：守卫能识别各种写法的 translate 覆盖，且不误报 x / y 与非 Motion 元素", () => {
    const head = 'import * as m from "motion/react-m";\n';
    // 修复前的命令面板写法
    expect(motionTranslateWrites("a.tsx", head + 'const A = () => <m.div initial={{ opacity: 0, scale: 0.96, translate: "0px -10px" }} animate={{ opacity: 1, scale: 1, translate: "0px 0px" }} className="narrow:-translate-x-1/2" />;')).toHaveLength(2);
    // 修复前的对话框写法：三元分支
    expect(motionTranslateWrites("b.tsx", head + 'const B = ({ n }) => <m.div initial={n ? { opacity: 0.4, translate: "0px 48px" } : { opacity: 0, translate: "0px 10px" }} />;')).toHaveLength(1);
    // 别名命名空间、字符串键、style、exit、同文件常量与展开
    expect(motionTranslateWrites("c.tsx", 'import * as Motion from "motion/react";\nconst C = () => <Motion.div exit={{ "translate": "0 4px" }} />;')).toHaveLength(1);
    expect(motionTranslateWrites("d.tsx", 'import { motion as M } from "framer-motion";\nconst D = () => <M.section style={{ translate: "0px 0px" }} />;')).toHaveLength(1);
    expect(motionTranslateWrites("e.tsx", 'import { motion } from "motion/react";\nconst shown = { opacity: 1, translate: "0px 0px" };\nconst E = () => <motion.div animate={shown} />;')).toHaveLength(1);
    expect(motionTranslateWrites("f.tsx", head + 'const base = { translate: "0 0" };\nconst F = () => <m.div animate={{ ...base, opacity: 1 }} />;')).toHaveLength(1);
    expect(motionTranslateWrites("g.tsx", head + 'const G = () => <m.div variants={{ hidden: { translate: "0 -8px" } }} />;')).toHaveLength(1);
    // 合法写法不误报
    expect(motionTranslateWrites("h.tsx", head + 'const H = () => <m.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="narrow:-translate-x-1/2" />;')).toEqual([]);
    expect(motionTranslateWrites("i.tsx", 'const I = () => <div animate={{ translate: "0 0" }} />;')).toEqual([]);
    expect(motionTranslateWrites("j.tsx", 'import * as m from "./local-m";\nconst J = () => <m.div animate={{ translate: "0 0" }} />;')).toEqual([]);
  });
});

describe("架构：统一声明式导航树、模块边界收口与冗余 eyebrow 守卫", () => {
  it("零向后兼容：已拆分的混装旧目录（monitoring / nodes / settings）与旧契约符号已彻底清除", () => {
    const legacyPaths = runtime.filter((f) => /^modules\/(monitoring|nodes|settings)\//.test(f.rel)).map((f) => f.rel);
    expect(legacyPaths).toEqual([]);

    const legacySymbols = /\b(MonitorSource|NodesSource|createControlMonitorSource|createControlNodesSource|GLOBAL_NAV|HOST_NAV_SECTIONS|GOVERNANCE_NAV_SECTIONS|ACCOUNT_NAV_MENU_ITEMS|SCOPE_BREADCRUMB_TITLE|buildAccountNavSections)\b|queryKeys\.host\.monitoring\b|queryKeys\.hub\.nodes\b/;
    const symbolOffenders = runtime
      .filter((f) => legacySymbols.test(f.text.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, "")))
      .map((f) => f.rel);
    expect(symbolOffenders).toEqual([]);
  });

  it("services 模块不反向依赖 discovery 模块（单向 DAG：discovery -> services -> service-alerts）", () => {
    const offenders = runtime
      .filter((f) => f.rel.startsWith("modules/services/"))
      .filter((f) => importedModules(f.text).some((imp) => /\.\.\/discovery(?:\/|$)/.test(imp)))
      .map((f) => f.rel);
    expect(offenders).toEqual([]);
  });

  it("页面不再通过 PageScaffold eyebrow 硬编码 nav.* / module.* 伪面包屑（保留合法语境眉标扩展空间）", () => {
    const pseudoBreadcrumb = /eyebrow=\{\s*t\(\s*["'](?:nav|module)\./;
    const offenders = runtime
      .filter((f) => f.rel.startsWith("modules/") && pseudoBreadcrumb.test(f.text))
      .map((f) => f.rel);
    expect(offenders).toEqual([]);
  });

  it("桌面端 Sidebar 不再接收重复的 eyebrow 属性，AccountMenu 与 Topbar 零硬编码导航表", () => {
    const sidebar = runtime.find((f) => f.rel === "layout/Sidebar.tsx")?.text ?? "";
    expect(sidebar).not.toMatch(/\beyebrow\??:/);

    const accountMenu = runtime.find((f) => f.rel === "session/AccountMenu.tsx")?.text ?? "";
    expect(accountMenu).not.toMatch(/\/account\/(settings|sessions|performance)/);

    const topbar = runtime.find((f) => f.rel === "layout/Topbar.tsx")?.text ?? "";
    expect(topbar).not.toMatch(/SCOPE_BREADCRUMB_TITLE/);
  });
});
