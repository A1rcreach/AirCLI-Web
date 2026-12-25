import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  classifyContrast,
  compositeOver,
  contrastRatio,
  deriveAccentHarmony,
  evaluateContrastPairs,
  formatColor,
  formatHex,
  formatHsl,
  formatOklch,
  formatRgb,
  hslaToRgba,
  oklchToRgba,
  parseCssColor,
  rgbaToHsla,
  rgbaToOklch,
  suggestLightnessAdjustment,
} from "./color-engine";
import {
  exportPresetJson,
  exportTokensCssDiff,
  hasUnsafeCssSyntax,
  importPresetJson,
  isSafeTokenValue,
} from "./studio-codec";
import {
  MAX_HISTORY_STEPS,
  applyStudioBatchPatch,
  applyThemeStudioNow,
  deleteStudioSnapshot,
  getThemeStudioState,
  historyCountsForTheme,
  loadStudioSnapshot,
  overridesForTheme,
  redoStudio,
  renameStudioSnapshot,
  resetStudioGroup,
  resetStudioRuntimeForTest,
  resetStudioTheme,
  resetStudioToken,
  saveStudioSnapshot,
  setAbCompareOriginal,
  setStudioTokenOverride,
  transitionPatch,
  undoStudio,
  type StudioState,
} from "./studio-store";
import { STUDIO_TOKENS, TOKEN_MAP } from "./token-schema";

afterEach(() => {
  resetStudioRuntimeForTest(document.documentElement);
});

describe("Layer 1: token-schema 单一真相源守卫", () => {
  it("STUDIO_TOKENS 中每个 CSS 变量均真实存在于 tokens.css 或 lumen-pack.css", () => {
    const tokensCss = readFileSync(resolve(process.cwd(), "src/styles/tokens.css"), "utf8");
    const lumenCss = readFileSync(resolve(process.cwd(), "src/theme/packs/lumen/lumen-pack.css"), "utf8");
    const combined = `${tokensCss}\n${lumenCss}`;

    const missing = STUDIO_TOKENS.filter((t) => !combined.includes(`${t.name}:`)).map((t) => t.name);
    expect(missing).toEqual([]);
  });

  it("不存在重复声明的令牌名", () => {
    expect(TOKEN_MAP.size).toBe(STUDIO_TOKENS.length);
  });
});

describe("Layer 2: color-engine 色彩解析、转换、对比度与主色派生", () => {
  it("准确解析 hex / rgb / rgba / hsl / hsla / oklch 与 transparent", () => {
    expect(parseCssColor("#fff")).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseCssColor("#3b28ff")).toEqual({ r: 59, g: 40, b: 255, a: 1 });
    expect(parseCssColor("#3b28ff80")).toEqual({ r: 59, g: 40, b: 255, a: 0.502 });
    expect(parseCssColor("rgb(194 237 255 / 0.25)")).toEqual({ r: 194, g: 237, b: 255, a: 0.25 });
    expect(parseCssColor("rgba(10, 20, 30, 50%)")).toEqual({ r: 10, g: 20, b: 30, a: 0.5 });
    expect(parseCssColor("hsl(210 100% 50%)")).toEqual({ r: 0, g: 128, b: 255, a: 1 });
    expect(parseCssColor("transparent")).toEqual({ r: 0, g: 0, b: 0, a: 0 });
    expect(parseCssColor("not-a-color")).toBeNull();
    expect(parseCssColor("url(javascript:alert(1))")).toBeNull();
  });

  it("sRGB ↔ HSL ↔ OKLCH 往返转换误差在 ±1 通道内", () => {
    const samples = [
      { r: 59, g: 40, b: 255, a: 1 },
      { r: 194, g: 237, b: 255, a: 0.72 },
      { r: 52, g: 211, b: 153, a: 1 },
      { r: 251, g: 113, b: 133, a: 0.85 },
    ];
    for (const sample of samples) {
      const viaOklch = oklchToRgba(rgbaToOklch(sample));
      expect(Math.abs(viaOklch.r - sample.r)).toBeLessThanOrEqual(1);
      expect(Math.abs(viaOklch.g - sample.g)).toBeLessThanOrEqual(1);
      expect(Math.abs(viaOklch.b - sample.b)).toBeLessThanOrEqual(1);
      expect(Math.abs(viaOklch.a - sample.a)).toBeLessThanOrEqual(0.01);

      const viaHsl = hslaToRgba(rgbaToHsla(sample));
      expect(Math.abs(viaHsl.r - sample.r)).toBeLessThanOrEqual(2);
      expect(Math.abs(viaHsl.g - sample.g)).toBeLessThanOrEqual(2);
      expect(Math.abs(viaHsl.b - sample.b)).toBeLessThanOrEqual(2);

      // Format -> re-parse round-trip
      for (const fmt of ["hex", "rgb", "hsl", "oklch"] as const) {
        const formatted = formatColor(sample, fmt);
        const reparsed = parseCssColor(formatted);
        expect(reparsed, `format=${fmt} str=${formatted}`).not.toBeNull();
        expect(Math.abs((reparsed?.r ?? 0) - sample.r)).toBeLessThanOrEqual(2);
        expect(Math.abs((reparsed?.g ?? 0) - sample.g)).toBeLessThanOrEqual(2);
        expect(Math.abs((reparsed?.b ?? 0) - sample.b)).toBeLessThanOrEqual(2);
      }
    }
    expect(formatHex({ r: 255, g: 255, b: 255, a: 1 })).toBe("#ffffff");
    expect(formatRgb({ r: 10, g: 20, b: 30, a: 0.5 })).toBe("rgb(10 20 30 / 0.5)");
    expect(formatHsl({ r: 0, g: 128, b: 255, a: 1 })).toMatch(/^hsl\(/);
    expect(formatOklch({ r: 59, g: 40, b: 255, a: 1 })).toMatch(/^oklch\(/);
  });

  it("WCAG 2.1 对比度真值验证（黑白 21:1、同色 1:1、半透明合成与自动明度微调）", () => {
    const black = { r: 0, g: 0, b: 0, a: 1 };
    const white = { r: 255, g: 255, b: 255, a: 1 };
    expect(contrastRatio(white, black)).toBe(21);
    expect(contrastRatio(black, black)).toBe(1);
    expect(classifyContrast(21)).toBe("AAA");
    expect(classifyContrast(4.6)).toBe("AA");
    expect(classifyContrast(3.5)).toBe("AA-large");
    expect(classifyContrast(2.1)).toBe("fail");

    // 半透明背景合成：50% 白叠加纯黑 => 中灰 rgb(128,128,128)
    const composed = compositeOver({ r: 255, g: 255, b: 255, a: 0.5 }, black);
    expect(composed.r).toBe(128);
    expect(composed.a).toBe(1);

    // 故意构造低对比灰字 on 深色底 -> 建议调亮且结果 >= 4.5:1
    const dimFg = { r: 60, g: 64, b: 80, a: 1 };
    const darkBg = { r: 12, g: 14, b: 20, a: 1 };
    expect(contrastRatio(dimFg, darkBg)).toBeLessThan(3);
    const suggestion = suggestLightnessAdjustment(dimFg, darkBg, 4.5);
    expect(suggestion).not.toBeNull();
    expect(suggestion?.direction).toBe("lighten");
    expect(suggestion?.achievedRatio).toBeGreaterThanOrEqual(4.5);

    // evaluateContrastPairs 端到端评估
    const evals = evaluateContrastPairs({
      "--color-text-primary": "#3c4050",
      "--color-bg-page": "#0c0e14",
      "--card-bg": "rgb(19 21 28 / 0.68)",
    });
    const bodyOnPage = evals.find((e) => e.spec.id === "body-on-page");
    expect(bodyOnPage?.passes).toBe(false);
    expect(bodyOnPage?.grade).toBe("fail");
    expect(bodyOnPage?.suggestion?.direction).toBe("lighten");
  });

  it("主色联动派生按暗/浅极性校准，并尊重 preserveManual 不覆盖用户手调项", () => {
    const seed = { r: 59, g: 130, b: 246, a: 1 }; // vibrant blue
    const darkDerived = deriveAccentHarmony(seed, "dark");
    const lightDerived = deriveAccentHarmony(seed, "light");

    expect(darkDerived["--color-accent-solid"]).toBe("#3b82f6");
    expect(darkDerived["--color-accent-tint"]).toMatch(/^rgb\(/);
    expect(darkDerived["--color-text-on-accent"]).toMatch(/^#(090a10|ffffff)$/);

    // 暗色强调文字明度高于浅色强调文字明度
    const darkAccent = parseCssColor(darkDerived["--color-accent-text"] ?? "");
    const lightAccent = parseCssColor(lightDerived["--color-accent-text"] ?? "");
    if (!darkAccent || !lightAccent) throw new Error("expected derived accent text colors");
    const darkTextL = rgbaToOklch(darkAccent).l;
    const lightTextL = rgbaToOklch(lightAccent).l;
    expect(darkTextL).toBeGreaterThan(lightTextL);

    // preserveManual 保留用户已手调的 --color-accent-tint
    const preserved = deriveAccentHarmony(seed, "dark", {
      preserveManual: { "--color-accent-tint": "rgb(255 0 0 / 0.2)" },
    });
    expect("--color-accent-tint" in preserved).toBe(false);
    expect("--color-accent-solid" in preserved).toBe(true);
  });
});

describe("Layer 3: studio-store 按主题隔离、撤销重做、A/B 对比、快照与零残留", () => {
  it("严格按主题分桶隔离，切换主题不串色且清空上一主题的行内属性", () => {
    const root = document.documentElement;
    applyThemeStudioNow("lumen", root);
    setStudioTokenOverride("lumen", "--color-accent-solid", "#ff6b6b", { immediate: true });
    setStudioTokenOverride("lumen", "--lumen-fresnel-strength", "0.85", { immediate: true });

    expect(root.style.getPropertyValue("--color-accent-solid")).toBe("#ff6b6b");
    expect(root.style.getPropertyValue("--lumen-fresnel-strength")).toBe("0.85");

    // 切换到 light：lumen 的所有覆盖必须被彻底清除
    applyThemeStudioNow("light", root);
    expect(root.style.getPropertyValue("--color-accent-solid")).toBe("");
    expect(root.style.getPropertyValue("--lumen-fresnel-strength")).toBe("");
    expect(overridesForTheme("light")).toEqual({});

    // 在 light 上设置独立颜色，不污染 lumen
    setStudioTokenOverride("light", "--color-accent-solid", "#10b981", { immediate: true });
    expect(root.style.getPropertyValue("--color-accent-solid")).toBe("#10b981");
    expect(overridesForTheme("lumen")["--color-accent-solid"]).toBe("#ff6b6b");

    // 切回 lumen，恢复 lumen 自己的覆盖
    applyThemeStudioNow("lumen", root);
    expect(root.style.getPropertyValue("--color-accent-solid")).toBe("#ff6b6b");
  });

  it("支持有界 Undo/Redo、A/B 对比不丢补丁、单项/分组/整主题一键还原零残留", () => {
    const root = document.documentElement;
    applyThemeStudioNow("dark", root);

    setStudioTokenOverride("dark", "--color-accent-solid", "#a855f7", { immediate: true });
    setStudioTokenOverride("dark", "--surface-blur", "24px", { immediate: true });
    expect(historyCountsForTheme("dark")).toEqual({ undoCount: 2, redoCount: 0 });

    // A/B 对比切到原版：DOM 行内覆盖全部清除，但补丁仍保留
    setAbCompareOriginal(true);
    expect(root.style.getPropertyValue("--color-accent-solid")).toBe("");
    expect(root.style.getPropertyValue("--surface-blur")).toBe("");
    expect(overridesForTheme("dark")["--color-accent-solid"]).toBe("#a855f7");

    // 切回调优版：覆盖立即恢复
    setAbCompareOriginal(false);
    expect(root.style.getPropertyValue("--color-accent-solid")).toBe("#a855f7");
    expect(root.style.getPropertyValue("--surface-blur")).toBe("24px");

    // Undo / Redo
    undoStudio("dark");
    expect(overridesForTheme("dark")["--surface-blur"]).toBeUndefined();
    expect(root.style.getPropertyValue("--surface-blur")).toBe("");
    expect(historyCountsForTheme("dark")).toEqual({ undoCount: 1, redoCount: 1 });

    redoStudio("dark");
    expect(overridesForTheme("dark")["--surface-blur"]).toBe("24px");
    expect(root.style.getPropertyValue("--surface-blur")).toBe("24px");

    // 单项重置 & 分组重置 & 整主题重置
    resetStudioToken("dark", "--surface-blur");
    expect(root.style.getPropertyValue("--surface-blur")).toBe("");

    applyStudioBatchPatch("dark", {
      "--color-accent-solid": "#f97316",
      "--color-accent-glow": "rgb(249 115 22 / 0.3)",
      "--radius-lg": "18px",
    });
    resetStudioGroup("dark", "accent");
    expect(overridesForTheme("dark")["--color-accent-solid"]).toBeUndefined();
    expect(overridesForTheme("dark")["--radius-lg"]).toBe("18px");

    resetStudioTheme("dark");
    expect(overridesForTheme("dark")).toEqual({});
    expect(root.style.getPropertyValue("--radius-lg")).toBe("");
  });

  it("有界历史栈上限为 MAX_HISTORY_STEPS (50)，防止内存无限增长", () => {
    let state: StudioState = { patches: {}, history: {}, abCompareOriginal: false, snapshots: [] };
    for (let i = 1; i <= 70; i++) {
      state = transitionPatch(state, "dark", { "--surface-blur": `${i}px` }, { now: i * 1000 });
    }
    expect(state.history.dark?.past.length).toBe(MAX_HISTORY_STEPS);
  });

  it("命名快照支持保存、加载、重命名与删除", () => {
    const root = document.documentElement;
    applyThemeStudioNow("lumen", root);
    setStudioTokenOverride("lumen", "--color-accent-solid", "#22d3ee", { immediate: true });

    const snap = saveStudioSnapshot("lumen", "霓虹青实验");
    if (!snap) throw new Error("expected snapshot");
    expect(getThemeStudioState().snapshots.length).toBe(1);

    resetStudioTheme("lumen");
    expect(overridesForTheme("lumen")).toEqual({});

    loadStudioSnapshot(snap.id);
    expect(overridesForTheme("lumen")["--color-accent-solid"]).toBe("#22d3ee");

    renameStudioSnapshot(snap.id, "霓虹青 v2");
    expect(getThemeStudioState().snapshots[0]?.name).toBe("霓虹青 v2");

    deleteStudioSnapshot(snap.id);
    expect(getThemeStudioState().snapshots.length).toBe(0);
  });
});

describe("Layer 4: studio-codec 安全校验、JSON 预设导入导出与 CSS diff 生成", () => {
  it("拒绝恶意 CSS 注入（url/分号/花括号/script/expression）与非法类型值", () => {
    const accentSpec = TOKEN_MAP.get("--color-accent-solid");
    const blurSpec = TOKEN_MAP.get("--surface-blur");
    if (!accentSpec || !blurSpec) throw new Error("expected token specs");

    expect(hasUnsafeCssSyntax("url(https://evil.example/a.png)")).toBe(true);
    expect(hasUnsafeCssSyntax("#fff; background: red")).toBe(true);
    expect(hasUnsafeCssSyntax("#fff } body { display: none")).toBe(true);
    expect(hasUnsafeCssSyntax("<script>alert(1)</script>")).toBe(true);
    expect(isSafeTokenValue(accentSpec, "expression(alert(1))")).toBe(false);
    expect(isSafeTokenValue(blurSpec, "16em")).toBe(false); // 单位不匹配 px
    expect(isSafeTokenValue(blurSpec, "-10px")).toBe(false); // 越界负模糊
    expect(isSafeTokenValue(blurSpec, "999px")).toBe(false); // 越界超大模糊
    expect(isSafeTokenValue(blurSpec, "16px")).toBe(true);
    expect(isSafeTokenValue(accentSpec, "oklch(0.75 0.16 240)")).toBe(true);

    const maliciousJson = JSON.stringify({
      schemaVersion: 1,
      theme: "dark",
      overrides: {
        "--color-accent-solid": "#fff; background: url(javascript:alert(1))",
      },
    });
    const res = importPresetJson(maliciousJson);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errors[0]).toContain("不安全 CSS 语法");
    }
  });

  it("JSON 预设导出/导入往返干净，未知令牌被安全过滤并产出告警", () => {
    const json = exportPresetJson(
      "lumen",
      { "--color-accent-solid": "#38bdf8", "--surface-blur": "20px" },
      { "--color-accent-solid": "#c2edff", "--surface-blur": "14px" },
      "曜光清透版",
    );
    const parsed = JSON.parse(json) as { overrides: Record<string, string> };
    parsed.overrides["--unknown-fake-token"] = "#123456";

    const imported = importPresetJson(JSON.stringify(parsed));
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.theme).toBe("lumen");
      expect(imported.name).toBe("曜光清透版");
      expect(imported.patch).toEqual({
        "--color-accent-solid": "#38bdf8",
        "--surface-blur": "20px",
      });
      expect(imported.warnings.length).toBe(1);
      expect(imported.warnings[0]).toContain("--unknown-fake-token");
    }
  });

  it("exportTokensCssDiff 按分组输出带改前->改后注释的合法 CSS 块", () => {
    const empty = exportTokensCssDiff("dark", {}, {});
    expect(empty).toContain("当前没有相对 tokens.css 的令牌修改");

    const diff = exportTokensCssDiff(
      "lumen",
      { "--color-accent-solid": "#38bdf8", "--surface-blur": "22px" },
      { "--color-accent-solid": "#c2edff", "--surface-blur": "14px" },
    );
    expect(diff).toContain('[data-theme="lumen"] {');
    expect(diff).toContain("--color-accent-solid: #38bdf8; /* #c2edff -> #38bdf8 */");
    expect(diff).toContain("--surface-blur: 22px; /* 14px -> 22px */");
  });
});

describe("对抗自审回归：自保隔离与彻底清场", () => {
  it("STUDIO_TOKENS 不包含任何 --studio-* 自身隔离变量，防止用户把自己调瞎", () => {
    const leaked = STUDIO_TOKENS.filter((t) => t.name.startsWith("--studio-"));
    expect(leaked).toEqual([]);
  });

  it("resetStudioTheme 即使面对外部残留的行内令牌也能彻底清零", () => {
    const root = document.documentElement;
    root.style.setProperty("--color-bg-page", "#000000");
    root.style.setProperty("--color-text-primary", "#000000");
    resetStudioTheme("dark", root);
    expect(root.style.getPropertyValue("--color-bg-page")).toBe("");
    expect(root.style.getPropertyValue("--color-text-primary")).toBe("");
  });

  it("exportTokensCssDiff 将 --lumen-* 路由到 lumen-pack.css @layer theme-override 而非 tokens.css", () => {
    const diff = exportTokensCssDiff(
      "lumen",
      {
        "--color-accent-solid": "#38bdf8",
        "--lumen-fresnel-strength": "0.85",
      },
      {
        "--color-accent-solid": "#c2edff",
        "--lumen-fresnel-strength": "0.7",
      },
    );
    expect(diff).toContain("src/styles/tokens.css (@layer tokens)");
    expect(diff).toContain("src/theme/packs/lumen/lumen-pack.css (@layer theme-override)");
    expect(diff).toContain("--lumen-fresnel-strength: 0.85;");
  });
});
