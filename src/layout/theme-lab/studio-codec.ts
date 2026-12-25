import { isThemeName } from "../../theme/theme";
import type { ThemeName } from "../../theme/types";
import { parseCssColor } from "./color-engine";
import {
  TOKEN_GROUPS,
  TOKEN_MAP,
  parseScalarValue,
  type TokenGroupId,
  type TokenOverrides,
  type TokenSpec,
} from "./token-schema";

/**
 * 第 4 层：导入/导出编解码与安全校验层（纯函数，零 React / 零 DOM 依赖）。
 * 负责严格 CSS 注入防御、JSON 预设包编解码以及可直接贴回 src/styles/tokens.css 的精确 diff 生成。
 */

const UNSAFE_CSS_PATTERN =
  /url\s*\(|expression\s*\(|javascript:|@import|behavior\s*:|-moz-binding|[;{}\\<>'"\r\n\0]|\/\*|\*\//i;

export function hasUnsafeCssSyntax(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 160) return true;
  return UNSAFE_CSS_PATTERN.test(trimmed);
}

/** 按令牌 Schema 类型执行严格白名单校验，杜绝任意 CSS 注入或非法值。 */
export function isSafeTokenValue(token: TokenSpec, value: string): boolean {
  if (typeof value !== "string" || hasUnsafeCssSyntax(value)) return false;
  const trimmed = value.trim();
  switch (token.kind) {
    case "color":
      return parseCssColor(trimmed) !== null;
    case "scalar": {
      const parsed = parseScalarValue(trimmed);
      if (!parsed) return false;
      if (parsed.unit !== token.unit) return false;
      return Number.isFinite(parsed.value) && parsed.value >= token.min && parsed.value <= token.max;
    }
    case "select":
      return token.options.some((o) => o.value === trimmed);
  }
}

export interface StudioPresetEnvelope {
  readonly schemaVersion: 1;
  readonly theme: ThemeName;
  readonly name?: string;
  readonly exportedAt: string;
  readonly overrides: Record<string, string>;
}

export type ImportPresetResult =
  | {
      readonly ok: true;
      readonly theme: ThemeName;
      readonly name?: string;
      readonly patch: Record<string, string>;
      readonly warnings: readonly string[];
    }
  | {
      readonly ok: false;
      readonly errors: readonly string[];
    };

/** 导出当前主题已修改的令牌为结构化 JSON 预设包。 */
export function exportPresetJson(
  theme: ThemeName,
  overrides: TokenOverrides,
  baselines: Readonly<Record<string, string>>,
  name?: string,
): string {
  const diff: Record<string, string> = {};
  for (const [key, val] of Object.entries(overrides)) {
    const spec = TOKEN_MAP.get(key);
    if (!spec || !isSafeTokenValue(spec, val)) continue;
    if (baselines[key] !== val) diff[key] = val;
  }
  const payload: StudioPresetEnvelope = {
    schemaVersion: 1,
    theme,
    ...(name?.trim() ? { name: name.trim() } : {}),
    exportedAt: new Date().toISOString(),
    overrides: diff,
  };
  return JSON.stringify(payload, null, 2);
}

/** 严格校验并导入 JSON 预设包；拒绝恶意 CSS 值，过滤未知令牌并报告精确错误/警告。 */
export function importPresetJson(rawJson: string): ImportPresetResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (e) {
    return {
      ok: false,
      errors: [`JSON 格式错误：${e instanceof Error ? e.message : "无法解析"}`],
    };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, errors: ["预设必须是 JSON 对象"] };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.schemaVersion !== 1) {
    return { ok: false, errors: [`不支持的 schemaVersion：${String(obj.schemaVersion)}`] };
  }
  if (!isThemeName(obj.theme)) {
    return { ok: false, errors: [`无效的目标主题：${String(obj.theme)}`] };
  }
  if (!obj.overrides || typeof obj.overrides !== "object" || Array.isArray(obj.overrides)) {
    return { ok: false, errors: ["缺少有效的 overrides 对象"] };
  }

  const patch: Record<string, string> = {};
  const errors: string[] = [];
  const warnings: string[] = [];

  for (const [key, rawVal] of Object.entries(obj.overrides as Record<string, unknown>)) {
    const spec = TOKEN_MAP.get(key);
    if (!spec) {
      warnings.push(`已忽略未知令牌：${key}`);
      continue;
    }
    if (spec.themes && !spec.themes.includes(obj.theme)) {
      warnings.push(`令牌 ${key} 不适用于主题 ${obj.theme}，已忽略`);
      continue;
    }
    if (typeof rawVal !== "string") {
      errors.push(`令牌 ${key} 的值必须是字符串`);
      continue;
    }
    if (hasUnsafeCssSyntax(rawVal)) {
      errors.push(`拒绝包含不安全 CSS 语法的值：${key}`);
      continue;
    }
    if (!isSafeTokenValue(spec, rawVal)) {
      errors.push(`令牌 ${key} 的值不符合类型约束：${rawVal}`);
      continue;
    }
    patch[key] = rawVal.trim();
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const name = typeof obj.name === "string" && obj.name.trim() ? obj.name.trim().slice(0, 60) : undefined;
  return { ok: true, theme: obj.theme, name, patch, warnings };
}

export type ExportLayer = "tokens" | "theme-override";

/** 条件类型：按 CSS 分层严格收窄合法导出目标文件，编译期禁止将 theme-override 令牌导出至 tokens.css。 */
export type ExportTargetFor<L extends ExportLayer> = L extends "tokens"
  ? "src/styles/tokens.css"
  : L extends "theme-override"
    ? "src/theme/packs/lumen/lumen-pack.css" | "src/theme/packs/glass/glass-pack.css"
    : never;

export interface ExportStudioPatchInput<L extends ExportLayer> {
  readonly layer: L;
  readonly target: ExportTargetFor<L>;
  readonly theme: ThemeName;
  readonly selector?: string;
  readonly overrides: TokenOverrides;
  readonly baselines: Readonly<Record<string, string>>;
}

export interface ExportStudioPatchResult<L extends ExportLayer> {
  readonly layer: L;
  readonly target: ExportTargetFor<L>;
  readonly css: string;
  readonly count: number;
}

/** 按给定层叠与条件目标文件生成单个分组 CSS 补丁块（ExportTargetFor<L> 真实接入运行时签名）。 */
export function exportStudioPatch<L extends ExportLayer>(
  input: ExportStudioPatchInput<L>,
): ExportStudioPatchResult<L> {
  const { layer, target, theme, overrides, baselines } = input;
  const selector = input.selector ?? `[data-theme="${theme}"]`;
  const grouped = new Map<TokenGroupId, { name: string; from: string; to: string }[]>();
  let count = 0;

  for (const [name, value] of Object.entries(overrides)) {
    const spec = TOKEN_MAP.get(name);
    if (!spec) continue;
    const from = baselines[name] ?? "";
    if (value === from) continue;
    const list = grouped.get(spec.group) ?? [];
    list.push({ name, from, to: value });
    grouped.set(spec.group, list);
    count++;
  }

  if (count === 0) {
    return {
      layer,
      target,
      count: 0,
      css: `/* ${selector} 当前没有相对 ${target} 的令牌修改 */`,
    };
  }

  const lines: string[] = [
    `/* AirCreach Theme Studio Diff · target: ${target} (@layer ${layer}) */`,
    `${selector} {`,
  ];
  for (const group of TOKEN_GROUPS) {
    const entries = grouped.get(group.id);
    if (!entries || entries.length === 0) continue;
    lines.push(`  /* ── ${group.label.zh} (${group.label.en}) ── */`);
    for (const entry of entries) {
      const comment = entry.from ? ` /* ${entry.from} -> ${entry.to} */` : "";
      lines.push(`  ${entry.name}: ${entry.to};${comment}`);
    }
  }
  lines.push("}");

  return {
    layer,
    target,
    count,
    css: lines.join("\n"),
  };
}

/** 导出可直接贴回目标 CSS 文件与对应 @layer 的分组 CSS diff 块（自动按令牌定义层拆分路由）。 */
export function exportTokensCssDiff(
  theme: ThemeName,
  overrides: TokenOverrides,
  baselines: Readonly<Record<string, string>>,
): string {
  const tokensOverrides: Record<string, string> = {};
  const lumenOverrides: Record<string, string> = {};
  const glassOverrides: Record<string, string> = {};

  for (const [name, value] of Object.entries(overrides)) {
    if (name.startsWith("--lumen-")) {
      lumenOverrides[name] = value;
    } else if (name.startsWith("--glass-")) {
      glassOverrides[name] = value;
    } else {
      tokensOverrides[name] = value;
    }
  }

  const blocks: string[] = [];

  const tokensRes = exportStudioPatch({
    layer: "tokens",
    target: "src/styles/tokens.css",
    theme,
    overrides: tokensOverrides,
    baselines,
  });
  if (tokensRes.count > 0) blocks.push(tokensRes.css);

  const lumenRes = exportStudioPatch({
    layer: "theme-override",
    target: "src/theme/packs/lumen/lumen-pack.css",
    theme: "lumen",
    selector: '[data-theme="lumen"]',
    overrides: lumenOverrides,
    baselines,
  });
  if (lumenRes.count > 0) blocks.push(lumenRes.css);

  const glassRes = exportStudioPatch({
    layer: "theme-override",
    target: "src/theme/packs/glass/glass-pack.css",
    theme: "glass",
    selector: '[data-theme="glass"]',
    overrides: glassOverrides,
    baselines,
  });
  if (glassRes.count > 0) blocks.push(glassRes.css);

  if (blocks.length === 0) {
    return `/* [data-theme="${theme}"] 当前没有相对 tokens.css 的令牌修改 */`;
  }

  return blocks.join("\n\n");
}
