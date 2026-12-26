import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { BREAKPOINTS } from "../primitive/viewport";

const root = join(import.meta.dirname, "..");

/**
 * 字面色值：十六进制色，或颜色函数后紧跟数字 / 小数的写法。
 * 边界用 (?<![a-zA-Z0-9-]) 而不是 \b，这样 Tailwind 任意值里以下划线相连的写法（shadow-[inset_0_1px_0_rgb(...)]、bg-[rgb(...)]）也能识别；
 * 覆盖 rgb/rgba/hsl/hsla/hwb/lab/lch/oklab/oklch。运行时拼接的 "rgb(" + x 不含字面数值，不算字面色值。
 */
const LITERAL_COLOR = /(?<![a-zA-Z0-9-])(?:(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(\s*[\d.]|#[0-9a-fA-F]{3,8}\b)/;

function hasLiteralColor(text: string): boolean {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
  return LITERAL_COLOR.test(code);
}
const tokens = readFileSync(join(root, "styles/tokens.css"), "utf8");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

describe("设计 token", () => {
  it("断点常量与 tokens.css 一致", () => {
    for (const [name, px] of Object.entries(BREAKPOINTS)) {
      expect(tokens).toContain(`--breakpoint-${name}: ${px}px;`);
    }
  });

  it("组件与布局里不出现字面量色值，只用变量", () => {
    const files = [...walk(join(root, "components")), ...walk(join(root, "layout"))].filter((f) => /\.(tsx?|css)$/.test(f) && !f.endsWith(".test.tsx"));
    const offenders = files.filter((f) => hasLiteralColor(readFileSync(f, "utf8"))).map((f) => f.slice(root.length + 1));
    expect(offenders).toEqual([]);
  });

  it("样式入口不再声明 dark 变体，零 [data-theme] 兼容分支；主题只由 tokens.css 的 [data-theme] 令牌块定义", () => {
    const appCss = readFileSync(join(root, "styles/app.css"), "utf8");
    expect(appCss).not.toMatch(/@custom-variant\s+dark\b/);
    expect(appCss).not.toMatch(/\[data-theme=/);
    const offenders = walk(root)
      .filter((f) => /\.(tsx?|css|html)$/.test(f) && !/\.(test)\./.test(f))
      .filter((f) => /\bdark:[a-z[!-]/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("已退场的死令牌与死样式不回潮：--blur-lg、--raw-nebula-600、.ac-topology-link", () => {
    expect(tokens).not.toMatch(/--blur-lg\s*:/);
    expect(tokens).not.toMatch(/--raw-nebula-600\s*:/);
    const css = walk(join(root, "styles")).filter((f) => f.endsWith(".css")).map((f) => readFileSync(f, "utf8")).join("\n");
    expect(css).not.toMatch(/\.ac-topology-link\b/);
  });

  it("src/settings 与 src/modules 的 TSX 不内联 backdropFilter，也不写 rgb()/rgba()/hsl()/#hex 字面色值；内联 boxShadow 不得含字面色值（允许 var(--…) 令牌或由令牌变量推导的动态色，如相位光晕）", () => {
    const files = [...walk(join(root, "settings")), ...walk(join(root, "modules"))].filter(
      (f) => f.endsWith(".tsx") && !f.endsWith(".test.tsx"),
    );
    const literalColor = LITERAL_COLOR;
    const offenders: string[] = [];
    for (const f of files) {
      const text = readFileSync(f, "utf8");
      const rel = f.slice(root.length + 1);
      if (/\b(?:Webkit)?[Bb]ackdropFilter\s*[:=]/.test(text)) offenders.push(rel + ": backdropFilter");
      for (const m of text.matchAll(/\b(?:Webkit)?[Bb]oxShadow\s*:\s*(`[^`]*`|"[^"]*"|'[^']*')/g)) {
        const value = m[1] ?? "";
        if (literalColor.test(value)) offenders.push(rel + ": boxShadow " + value.trim());
      }
      // 去掉注释后检查字面色值（含 className 任意值与内联 style）
      const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
      if (literalColor.test(code)) offenders.push(rel + ": literal color");
    }
    expect(offenders).toEqual([]);
  });

  it("字面色值守卫识别 Tailwind 任意值（下划线相连）、oklch/oklab 与模板字符串，且不误伤 color-mix 与运行时拼接", () => {
    for (const bad of [
      "shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]",
      "bg-[rgb(255_255_255/0.28)]",
      "shadow-[inset_0_1px_2px_rgb(0_0_0/0.12)]",
      "color: oklch(0.7 0.1 120)",
      "color: oklab(0.7 0.1 0.1)",
      "style={{ color: `oklch(0.78 0.12 ${hue})` }}",
      "border-color: rgba(0, 0, 0, 0.2)",
      "color: #fff",
    ]) expect(hasLiteralColor(bad), bad).toBe(true);
    for (const ok of [
      "color-mix(in oklab, currentColor 13%, transparent)",
      'return "rgb(" + level(v) + " " + level(v) + " " + level(v) + ")";',
      "shadow-(--overlay-shadow)",
      "bg-hold-progress shadow-well",
    ]) expect(hasLiteralColor(ok), ok).toBe(false);
  });

  it("主题预览磨砂令牌在 :root 有默认值，glass 主题可覆写，任何主题都不会静默透明", () => {
    const rootStart = tokens.indexOf("@layer tokens {\n:root {");
    expect(rootStart).toBeGreaterThan(-1);
    const rootBlock = tokens.slice(rootStart, tokens.indexOf("\n}", rootStart));
    for (const tok of ["--theme-preview-frost-blob-a", "--theme-preview-frost-blob-b", "--theme-preview-frost-pane-bg", "--theme-preview-frost-pane-border", "--theme-preview-frost-pane-shadow"]) {
      expect(rootBlock, tok).toMatch(new RegExp(tok + ":\\s*[^;]+;"));
    }
  });

  it("合并日志成员标签的亮度 / 彩度按主题定义，浅色与玻璃主题更暗以保证对比度", () => {
    const block = (sel: string) => {
      const i = tokens.indexOf(sel + " {");
      expect(i, sel).toBeGreaterThan(-1);
      return tokens.slice(i, tokens.indexOf("\n}", i));
    };
    const lOf = (b: string) => Number(/--log-member-l:\s*([\d.]+)/.exec(b)?.[1]);
    const dark = lOf(block(':root,\n[data-theme="dark"]'));
    expect(dark).toBeGreaterThan(0.6);
    for (const sel of ['[data-theme="light"]', '[data-theme="glass"]']) {
      const l = lOf(block(sel));
      expect(l, sel).toBeGreaterThan(0);
      expect(l, sel).toBeLessThan(0.6);
    }
    const materials = readFileSync(join(root, "styles/materials.css"), "utf8");
    expect(materials).toContain("oklch(var(--log-member-l) var(--log-member-c) var(--log-member-hue, 0))");
  });

  it("不存在杂物目录", () => {
    const dirs = walk(root).map((f) => f.slice(root.length));
    expect(dirs.some((d) => /\/(common|utils|helpers|misc|shared)\//.test(d))).toBe(false);
  });

  it("样式源码不手写 -webkit-backdrop-filter 声明：压缩时它会顶掉标准 backdrop-filter，而现代 Chromium 不支持该前缀，导致全站磨砂模糊失效", () => {
    const offenders = walk(root)
      .filter((f) => f.endsWith(".css"))
      .filter((f) => /(^|[;{\s])-webkit-backdrop-filter\s*:/.test(readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "")))
      .map((f) => f.slice(root.length + 1));
    expect(offenders).toEqual([]);
  });

  it("prefers-reduced-transparency 降级块在 :root 清零浮层与遮罩模糊半径", () => {
    const start = tokens.indexOf("@media (prefers-reduced-transparency: reduce) {");
    expect(start).toBeGreaterThan(-1);
    const rootStart = tokens.indexOf(":root {", start);
    expect(rootStart).toBeGreaterThan(start);
    const rootBlock = tokens.slice(rootStart, tokens.indexOf("\n  }", rootStart));
    for (const tok of ["--material-glass-blur", "--surface-blur", "--overlay-blur", "--scrim-blur"]) {
      expect(rootBlock, tok).toMatch(new RegExp(tok + ":\\s*0px;"));
    }
  });

  it("JSX 引用的仓库自定义样式类（materials / theme / motion 中定义的工具类与 ac-* 类）都有对应 CSS 定义，不留悬空引用", () => {
    const css = walk(root)
      .filter((f) => f.endsWith(".css"))
      .map((f) => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, ""))
      .join("\n");
    const defined = new Set<string>();
    for (const m of css.matchAll(/@utility\s+([a-zA-Z][\w-]*)/g)) if (m[1]) defined.add(m[1]);
    for (const m of css.matchAll(/\.(ac-[a-zA-Z0-9_-]+)/g)) if (m[1]) defined.add(m[1]);
    for (const name of ["scroll-strip", "material-overlay", "material-contour", "brand-text", "ac-skeleton", "ac-status"]) {
      expect(defined.has(name), name).toBe(true);
    }
    // 核对仓库自定义命名空间：ac-* / material-* / surface-* / brand-* / scroll-* 等
    const custom = /^(?:ac-|material-|surface-|brand-|scroll-|hairline-|horizon-|trail-|type-|no-scrollbar$)/;
    const offenders: string[] = [];
    for (const f of walk(root).filter((f) => f.endsWith(".tsx") && !f.endsWith(".test.tsx"))) {
      const text = readFileSync(f, "utf8");
      for (const m of text.matchAll(/className=(?:"([^"]*)"|\{clsx\(([\s\S]*?)\)\}|\{`([^`]*)`\})/g)) {
        const body = (m[1] ?? m[2] ?? m[3] ?? "").replace(/\$\{[^}]*\}/g, " ");
        for (const raw of body.split(/[\s"'`,()]+/)) {
          const cls = raw.replace(/^(?:[a-z-]+:)+/, "").replace(/^!/, "");
          if (!cls || !custom.test(cls) || cls.includes("[") || cls.includes("/")) continue;
          if (!defined.has(cls)) offenders.push(f.slice(root.length + 1) + ": " + cls);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("源码使用的 Tailwind 具名圆角档位都在 tokens.css 中定义（档位从 tokens.css 动态读取），避免 --radius-*: initial 清零后未定义档位静默渲染成 0px 尖角", () => {
    // 动态解析 tokens.css 中定义的 --radius-<key>；reset 行 --radius-*: initial 的 key 为 *，不会被 [a-z0-9]+ 匹配
    const definedRadii = new Set<string>();
    for (const m of tokens.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/--radius-([a-z0-9]+)\s*:/g)) if (m[1]) definedRadii.add(m[1]);
    expect(definedRadii.size).toBeGreaterThan(0);

    // rounded / rounded-<side> 使用默认圆角；rounded-none、rounded-full 为 Tailwind 内建；rounded-[…] 任意值与 rounded-(…) 变量写法不在具名档位之列
    const builtin = new Set(["none", "full"]);
    const sides = new Set(["t", "r", "b", "l", "tl", "tr", "br", "bl", "s", "e", "ss", "se", "ee", "es"]);
    const radiusClass = /(?<![\w-])rounded-(?:(?:tl|tr|br|bl|ss|se|ee|es|t|r|b|l|s|e)-)?([a-z0-9]+)(?![\w-])/g;
    const undefinedRadii = (text: string): string[] => {
      const found: string[] = [];
      for (const m of text.matchAll(radiusClass)) {
        const key = m[1] ?? "";
        if (builtin.has(key) || sides.has(key) || definedRadii.has(key)) continue;
        found.push(m[0]);
      }
      return found;
    };

    // 守卫自身有效性：能识别带变体 / 方向前缀的未定义档位，且不误伤合法写法与动态模板拼接
    const probe = ["rounded-" + "3xl", "narrow:rounded-t-" + "3xl", "!rounded-ss-" + "4xl", "rounded-2xl", "rounded-t-2xl", "rounded-none", "rounded-full", "rounded-tl", "rounded-[3px]", "rounded-(--card-radius)", "rounded-${size}"].join(" ");
    expect(undefinedRadii(probe)).toEqual(["rounded-" + "3xl", "rounded-t-" + "3xl", "rounded-ss-" + "4xl"]);

    const offenders: string[] = [];
    for (const f of walk(root).filter((f) => /\.tsx?$/.test(f))) {
      for (const cls of undefinedRadii(readFileSync(f, "utf8"))) offenders.push(f.slice(root.length + 1) + ": " + cls);
    }
    expect(offenders).toEqual([]);
  });
});
