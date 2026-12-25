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

/**
 * 按令牌实际定义层路由导出目标，避免将 @layer theme-override 中的主题包专属变量（如 --lumen-*）
 * 错误建议贴回 src/styles/tokens.css 的 @layer tokens（否则会被 theme-override 层静默覆盖）。
 */
function resolveExportDestination(
  theme: ThemeName,
  tokenName: string,
): { readonly file: string; readonly layer: "tokens" | "theme-override"; readonly selector: string } {
  if (tokenName.startsWith("--lumen-")) {
    return {
      file: "src/theme/packs/lumen/lumen-pack.css",
      layer: "theme-override",
      selector: `[data-theme="lumen"]`,
    };
  }
  return {
    file: "src/styles/tokens.css",
    layer: "tokens",
    selector: `[data-theme="${theme}"]`,
  };
}

/** 导出可直接贴回目标 CSS 文件与对应 @layer 的分组 CSS diff 块。 */
export function exportTokensCssDiff(
  theme: ThemeName,
  overrides: TokenOverrides,
  baselines: Readonly<Record<string, string>>,
): string {
  type Entry = { name: string; from: string; to: string };
  type Block = {
    readonly file: string;
    readonly layer: "tokens" | "theme-override";
    readonly selector: string;
    readonly grouped: Map<TokenGroupId, Entry[]>;
  };

  const blocks = new Map<string, Block>();

  for (const [name, value] of Object.entries(overrides)) {
    const spec = TOKEN_MAP.get(name);
    if (!spec) continue;
    const from = baselines[name] ?? "";
    if (value === from) continue;
    const dest = resolveExportDestination(theme, name);
    const key = `${dest.file}::${dest.layer}::${dest.selector}`;
    let block = blocks.get(key);
    if (!block) {
      block = { ...dest, grouped: new Map() };
      blocks.set(key, block);
    }
    const list = block.grouped.get(spec.group) ?? [];
    list.push({ name, from, to: value });
    block.grouped.set(spec.group, list);
  }

  if (blocks.size === 0) {
    return `/* [data-theme="${theme}"] 当前没有相对 tokens.css 的令牌修改 */`;
  }

  const out: string[] = [];
  for (const block of blocks.values()) {
    const lines: string[] = [
      `/* AirCreach Theme Studio Diff · target: ${block.file} (@layer ${block.layer}) */`,
      `${block.selector} {`,
    ];
    for (const group of TOKEN_GROUPS) {
      const entries = block.grouped.get(group.id);
      if (!entries || entries.length === 0) continue;
      lines.push(`  /* ── ${group.label.zh} (${group.label.en}) ── */`);
      for (const entry of entries) {
        const comment = entry.from ? ` /* ${entry.from} -> ${entry.to} */` : "";
        lines.push(`  ${entry.name}: ${entry.to};${comment}`);
      }
    }
    lines.push("}");
    out.push(lines.join("\n"));
  }

  return out.join("\n\n");
}
