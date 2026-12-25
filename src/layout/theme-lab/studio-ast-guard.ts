import postcss, { type AtRule, type Comment, type Declaration, type Node, type Root, type Rule } from "postcss";
import type { ThemeName } from "../../theme/types";
import type { TokenSpec } from "./token-schema";

export interface AstGuardViolation {
  readonly rule:
    | "studio-annotation-unregistered"
    | "studio-token-undefined"
    | "silent-dark-optical-fallback"
    | "unlayered-tokens-rule"
    | "theme-pack-coupled-selector";
  readonly message: string;
  readonly detail?: string;
}

function parseCss(css: string, from = "input.css"): Root {
  return postcss.parse(css, { from });
}

function extractThemeTargets(selector: string): { isRoot: boolean; themes: string[] } {
  const isRoot = /:root\b/.test(selector);
  const themes: string[] = [];
  const re = /\[data-theme=["']([^"']+)["']\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(selector)) !== null) {
    if (m[1]) themes.push(m[1]);
  }
  return { isRoot, themes };
}

function hasStudioAnnotation(decl: Declaration): boolean {
  const prev: Node | undefined = decl.prev();
  if (prev?.type === "comment" && /@studio\b/.test((prev as Comment).text)) {
    return true;
  }
  const next: Node | undefined = decl.next();
  if (
    next?.type === "comment" &&
    next.source?.start?.line === decl.source?.start?.line &&
    /@studio\b/.test((next as Comment).text)
  ) {
    return true;
  }
  return false;
}

/**
 * 守卫 1：凡标注 @studio 注释的自定义属性必须在 STUDIO_TOKENS 中登记；
 * 未标 @studio 的普通内部/辅助变量默认放行，不阻碍正常开发扩展。
 */
export function checkStudioAnnotatedTokens(
  cssSources: readonly { readonly file: string; readonly css: string }[],
  registeredNames: ReadonlySet<string>,
): AstGuardViolation[] {
  const violations: AstGuardViolation[] = [];
  for (const src of cssSources) {
    const root = parseCss(src.css, src.file);
    root.walkDecls((decl) => {
      if (!decl.prop.startsWith("--")) return;
      if (!hasStudioAnnotation(decl)) return;
      if (!registeredNames.has(decl.prop)) {
        violations.push({
          rule: "studio-annotation-unregistered",
          message: `${src.file} 中标注 @studio 的令牌 ${decl.prop} 未在 STUDIO_TOKENS 登记`,
          detail: decl.prop,
        });
      }
    });
  }
  return violations;
}

/**
 * 守卫 2：STUDIO_TOKENS 中登记的每个变量，必须在根作用域（:root）或对应主题作用域中存在合法定义。
 */
export function checkStudioTokensDefined(
  cssSources: readonly { readonly file: string; readonly css: string }[],
  tokens: readonly TokenSpec[],
): AstGuardViolation[] {
  const rootDefs = new Set<string>();
  const themeDefs = new Map<string, Set<string>>();

  for (const src of cssSources) {
    const root = parseCss(src.css, src.file);
    // Tailwind v4 @theme 块在编译期展开至 :root
    root.walkAtRules("theme", (atRule) => {
      atRule.walkDecls((decl) => {
        if (decl.prop.startsWith("--")) rootDefs.add(decl.prop);
      });
    });
    root.walkRules((rule) => {
      const { isRoot, themes } = extractThemeTargets(rule.selector);
      if (!isRoot && themes.length === 0) return;
      rule.walkDecls((decl) => {
        if (!decl.prop.startsWith("--")) return;
        if (isRoot) rootDefs.add(decl.prop);
        for (const t of themes) {
          let set = themeDefs.get(t);
          if (!set) {
            set = new Set();
            themeDefs.set(t, set);
          }
          set.add(decl.prop);
        }
      });
    });
  }

  const violations: AstGuardViolation[] = [];
  for (const spec of tokens) {
    if (rootDefs.has(spec.name)) continue;
    if (spec.themes && spec.themes.length > 0) {
      const missingThemes = spec.themes.filter((t) => !themeDefs.get(t)?.has(spec.name));
      if (missingThemes.length === 0) continue;
      violations.push({
        rule: "studio-token-undefined",
        message: `STUDIO_TOKENS 中的 ${spec.name} 在声明主题 [${missingThemes.join(", ")}] 中缺少定义`,
        detail: spec.name,
      });
      continue;
    }
    const definedInDefaultTheme = themeDefs.get("dark")?.has(spec.name) ?? false;
    if (definedInDefaultTheme) continue;
    violations.push({
      rule: "studio-token-undefined",
      message: `STUDIO_TOKENS 中的 ${spec.name} 未在 :root 或默认主题中定义`,
      detail: spec.name,
    });
  }
  return violations;
}

export const CORE_OPTICAL_TOKENS = [
  "--spotlight-subtle",
  "--spotlight-accent",
  "--meter-shimmer",
  "--overlay-bg",
  "--scrim-bg",
  "--overlay-rim",
  "--overlay-shadow",
] as const;

/**
 * 守卫 3：非 dark 主题不得静默回落到 dark 字面光学值（至少覆盖核心聚光/浮层/遮罩变量）。
 */
export function checkNoSilentDarkOpticalFallback(
  tokensCss: string,
  themes: readonly ThemeName[],
  requiredTokens: readonly string[] = CORE_OPTICAL_TOKENS,
): AstGuardViolation[] {
  const root = parseCss(tokensCss, "tokens.css");
  const declaredByTheme = new Map<string, Set<string>>();

  root.walkRules((rule) => {
    const { themes: matched } = extractThemeTargets(rule.selector);
    if (matched.length === 0) return;
    rule.walkDecls((decl) => {
      if (!decl.prop.startsWith("--")) return;
      for (const t of matched) {
        let set = declaredByTheme.get(t);
        if (!set) {
          set = new Set();
          declaredByTheme.set(t, set);
        }
        set.add(decl.prop);
      }
    });
  });

  const violations: AstGuardViolation[] = [];
  for (const theme of themes) {
    if (theme === "dark") continue;
    const set = declaredByTheme.get(theme) ?? new Set<string>();
    for (const token of requiredTokens) {
      if (!set.has(token)) {
        violations.push({
          rule: "silent-dark-optical-fallback",
          message: `主题 [data-theme="${theme}"] 缺少核心光学令牌 ${token}，会静默回落到 dark 字面值`,
          detail: `${theme}:${token}`,
        });
      }
    }
  }
  return violations;
}

/**
 * 守卫 4：tokens.css 禁止在 @layer 之外散落未分层选择器（顶层只允许注释、@charset 或 @layer）。
 */
export function checkTokensCssStrictlyLayered(tokensCss: string): AstGuardViolation[] {
  const root = parseCss(tokensCss, "tokens.css");
  const violations: AstGuardViolation[] = [];

  for (const node of root.nodes) {
    if (node.type === "comment") continue;
    if (node.type === "atrule") {
      const at = node as AtRule;
      if (at.name === "layer" || at.name === "charset" || at.name === "theme") continue;
      violations.push({
        rule: "unlayered-tokens-rule",
        message: `tokens.css 顶层出现位于 @layer 之外的 @${at.name} 规则`,
        detail: `@${at.name} ${at.params}`,
      });
      continue;
    }
    if (node.type === "rule") {
      const rule = node as Rule;
      violations.push({
        rule: "unlayered-tokens-rule",
        message: `tokens.css 顶层出现位于 @layer 之外的选择器: ${rule.selector}`,
        detail: rule.selector,
      });
    }
  }
  return violations;
}

/**
 * 守卫 5：主题包 CSS（theme/packs/**）禁止直接选业务类名或 [role=]。
 * 允许主题包自身私有舞台命名空间 .ac-<packName>-*（如 glass 包的 .ac-glass-stage）。
 */
export function checkThemePackSelectorsClean(
  packCss: string,
  packName: string,
): AstGuardViolation[] {
  const root = parseCss(packCss, `${packName}-pack.css`);
  const violations: AstGuardViolation[] = [];
  const allowedClassPrefix = `.ac-${packName}-`;

  root.walkRules((rule) => {
    // 跳过 @keyframes 内部帧选择器（from / to / 50%）
    if (rule.parent?.type === "atrule" && (rule.parent as AtRule).name === "keyframes") {
      return;
    }
    const sel = rule.selector;
    if (/\[role\s*=/.test(sel)) {
      violations.push({
        rule: "theme-pack-coupled-selector",
        message: `主题包 ${packName} 禁止使用 [role=] 耦合选择器: ${sel}`,
        detail: sel,
      });
    }
    const classMatches = sel.match(/\.[a-zA-Z_-][a-zA-Z0-9_-]*/g) ?? [];
    for (const cls of classMatches) {
      if (!cls.startsWith(allowedClassPrefix)) {
        violations.push({
          rule: "theme-pack-coupled-selector",
          message: `主题包 ${packName} 禁止直接耦合业务类名 ${cls}（选择器: ${sel}）`,
          detail: cls,
        });
      }
    }
  });
  return violations;
}
