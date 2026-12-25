import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { THEMES } from "../../theme/types";
import { STUDIO_TOKENS } from "./token-schema";
import { exportStudioPatch, type ExportTargetFor } from "./studio-codec";
import { ROLE_CONTRAST_RULES, defineRoleContrastRule } from "./color-engine";
import {
  checkNoSilentDarkOpticalFallback,
  checkStudioAnnotatedTokens,
  checkStudioTokensDefined,
  checkThemePackSelectorsClean,
  checkTokensCssStrictlyLayered,
} from "./studio-ast-guard";

const themeCss = readFileSync(resolve(process.cwd(), "src/styles/theme.css"), "utf8");
const tokensCss = readFileSync(resolve(process.cwd(), "src/styles/tokens.css"), "utf8");
const glassPackCss = readFileSync(resolve(process.cwd(), "src/theme/packs/glass/glass-pack.css"), "utf8");
const lumenPackCss = readFileSync(resolve(process.cwd(), "src/theme/packs/lumen/lumen-pack.css"), "utf8");

describe("PostCSS AST 双向守卫（真实仓库核验）", () => {
  const realSources = [
    { file: "src/styles/theme.css", css: themeCss },
    { file: "src/styles/tokens.css", css: tokensCss },
    { file: "src/theme/packs/glass/glass-pack.css", css: glassPackCss },
    { file: "src/theme/packs/lumen/lumen-pack.css", css: lumenPackCss },
  ];
  const registered = new Set<string>(STUDIO_TOKENS.map((t) => t.name));

  it("守卫 1：仓库中标注 @studio 的令牌全部在 STUDIO_TOKENS 登记", () => {
    expect(checkStudioAnnotatedTokens(realSources, registered)).toEqual([]);
  });

  it("守卫 2：STUDIO_TOKENS 引用的每个令牌在 :root 或声明主题中均有合法定义", () => {
    expect(checkStudioTokensDefined(realSources, STUDIO_TOKENS)).toEqual([]);
  });

  it("守卫 3：全量非 dark 主题均显式声明核心光学令牌，无暗色静默回落", () => {
    expect(checkNoSilentDarkOpticalFallback(tokensCss, THEMES)).toEqual([]);
  });

  it("守卫 4：tokens.css 严格分层，@layer 之外零散落选择器", () => {
    expect(checkTokensCssStrictlyLayered(tokensCss)).toEqual([]);
  });

  it("守卫 5：glass 与 lumen 主题包零业务类名与 [role=] 耦合选择器", () => {
    expect(checkThemePackSelectorsClean(glassPackCss, "glass")).toEqual([]);
    expect(checkThemePackSelectorsClean(lumenPackCss, "lumen")).toEqual([]);
  });
});

describe("PostCSS AST 守卫反向坏样本验证（证明守卫真能拦截且对合法扩展放行）", () => {
  it("坏样本 1：漏登 @studio 变量必须被拦截；普通未标注辅助变量必须放行", () => {
    const badCss = `@layer tokens { :root { /* @studio */ --ghost-unregistered-token: currentColor; --internal-helper: 4px; } }`;
    const violations = checkStudioAnnotatedTokens(
      [{ file: "bad.css", css: badCss }],
      new Set(["--color-bg-page"]),
    );
    expect(violations).toHaveLength(1);
    expect(violations[0]?.rule).toBe("studio-annotation-unregistered");
    expect(violations[0]?.detail).toBe("--ghost-unregistered-token");

    // 合法扩展：新增未标 @studio 的内部变量放行
    const okCss = `@layer tokens { :root { --brand-new-helper-var: 12px; } }`;
    expect(checkStudioAnnotatedTokens([{ file: "ok.css", css: okCss }], new Set())).toEqual([]);
  });

  it("坏样本 2：STUDIO_TOKENS 引用未定义变量必须被拦截", () => {
    const violations = checkStudioTokensDefined(
      [{ file: "tokens.css", css: `@layer tokens { :root { --color-bg-page: transparent; } }` }],
      [
        {
          name: "--nonexistent-studio-var",
          label: { zh: "幽灵变量", en: "Ghost" },
          group: "accent",
          kind: "color",
        },
      ],
    );
    expect(violations).toHaveLength(1);
    expect(violations[0]?.rule).toBe("studio-token-undefined");
  });

  it("坏样本 3：非 dark 主题缺失核心光学变量（静默回落 dark）必须被拦截；完整声明新主题必须放行", () => {
    const badCss = `@layer tokens {
      :root, [data-theme="dark"] { --spotlight-subtle: Canvas; --overlay-bg: Canvas; }
      [data-theme="light"] { --overlay-bg: currentColor; }
    }`;
    const violations = checkNoSilentDarkOpticalFallback(badCss, ["dark", "light"], [
      "--spotlight-subtle",
      "--overlay-bg",
    ]);
    expect(violations).toHaveLength(1);
    expect(violations[0]?.rule).toBe("silent-dark-optical-fallback");
    expect(violations[0]?.detail).toBe("light:--spotlight-subtle");

    // 合法扩展：完整声明光学变量的主题放行
    const okCss = `@layer tokens {
      :root, [data-theme="dark"] { --spotlight-subtle: Canvas; --overlay-bg: Canvas; }
      [data-theme="light"] { --spotlight-subtle: CanvasText; --overlay-bg: currentColor; }
    }`;
    expect(
      checkNoSilentDarkOpticalFallback(okCss, ["dark", "light"], ["--spotlight-subtle", "--overlay-bg"]),
    ).toEqual([]);
  });

  it("坏样本 4：tokens.css 在 @layer 外散落规则必须被拦截", () => {
    const badCss = `@layer tokens { :root { --a: 1; } }
    [data-theme="dark"] { --leaked-outside: transparent; }`;
    const violations = checkTokensCssStrictlyLayered(badCss);
    expect(violations).toHaveLength(1);
    expect(violations[0]?.rule).toBe("unlayered-tokens-rule");
  });

  it("坏样本 5：主题包内写业务类名或 [role=] 必须被拦截；自身私有舞台类与 [data-surface] 必须放行", () => {
    const badCss = `@layer theme-override {
      [data-theme="lumen"] .ac-host-card { opacity: 0.5; }
      [data-theme="lumen"] [role="dialog"] { opacity: 1; }
    }`;
    const violations = checkThemePackSelectorsClean(badCss, "lumen");
    expect(violations.length).toBe(2);
    expect(violations.every((v) => v.rule === "theme-pack-coupled-selector")).toBe(true);

    const okCss = `@layer theme-override {
      .ac-lumen-stage { opacity: 1; }
      [data-theme="lumen"] [data-surface="overlay"] { opacity: 1; }
    }`;
    expect(checkThemePackSelectorsClean(okCss, "lumen")).toEqual([]);
  });
});

describe("类型级契约：RoleContrastRule<R> 与 ExportTargetFor<Layer>", () => {
  it("ROLE_CONTRAST_RULES 覆盖全部内容表面角色且编译期收窄 bgToken", () => {
    expect(ROLE_CONTRAST_RULES.map((r) => r.role)).toEqual([
      "canvas",
      "chrome",
      "panel",
      "elevated",
      "overlay",
    ]);
    const badRule = defineRoleContrastRule<"panel">({
      id: "test",
      role: "panel",
      label: { zh: "测试", en: "Test" },
      fgToken: "--color-text-primary",
      // @ts-expect-error 编译期禁止给 panel 角色绑定 --overlay-bg
      bgToken: "--overlay-bg",
      minRatio: 4.5,
    });
    expect(badRule).toBeDefined();
  });

  it("exportStudioPatch<Layer> 真实接入条件类型 ExportTargetFor<Layer>", () => {
    const target: ExportTargetFor<"theme-override"> = "src/theme/packs/lumen/lumen-pack.css";
    const res = exportStudioPatch({
      layer: "theme-override",
      target,
      theme: "lumen",
      overrides: { "--lumen-fresnel-strength": "0.5" },
      baselines: { "--lumen-fresnel-strength": "0.42" },
    });
    expect(res.count).toBe(1);
    expect(res.css).toContain("src/theme/packs/lumen/lumen-pack.css (@layer theme-override)");

    // @ts-expect-error 编译期禁止给 tokens 层传入 theme-override 目标文件
    const wrongTarget: ExportTargetFor<"tokens"> = "src/theme/packs/lumen/lumen-pack.css";
    expect(wrongTarget).toBeDefined();
  });
});
