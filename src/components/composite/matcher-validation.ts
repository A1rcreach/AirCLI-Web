import type { NotifyMatcherSpec } from "../../contract/contract";
import { includesLiteral } from "../../primitive/includes-literal";

/** 与后端 internal/primitive/matcher 完全一致的运算符枚举 */
export const MATCHER_OPS = ["=", "!=", "=~", "!~"] as const;
export type MatcherOp = (typeof MATCHER_OPS)[number];

export interface MatcherValidationError {
  readonly index: number;
  readonly field: "name" | "op" | "pattern";
  readonly code: "empty_name" | "invalid_op" | "invalid_regex";
}

export const REGEX_MATCHER_OPS: ReadonlySet<string> = new Set(["=~", "!~"]);

export function isMatcherOp(op: string): op is MatcherOp {
  return includesLiteral(MATCHER_OPS, op);
}

/** 检测 Go RE2 专有命名捕获组语法（JS RegExp 不支持，不应误报为无效正则）。 */
export function hasRe2NamedGroup(pattern: string): boolean {
  return pattern.includes("(?P<");
}

/** 校验单条匹配器规格（非空标签名、合法运算符、正则语法可编译）。 */
export function validateMatcher(spec: NotifyMatcherSpec, index: number): MatcherValidationError | null {
  if (!spec.name.trim()) {
    return { index, field: "name", code: "empty_name" };
  }
  if (!isMatcherOp(spec.op)) {
    return { index, field: "op", code: "invalid_op" };
  }
  if (REGEX_MATCHER_OPS.has(spec.op)) {
    if (hasRe2NamedGroup(spec.pattern)) {
      return null;
    }
    try {
      new RegExp("^(?:" + spec.pattern + ")$");
    } catch {
      return { index, field: "pattern", code: "invalid_regex" };
    }
  }
  return null;
}

/** 校验匹配器列表，返回全部错误项。 */
export function validateMatchers(specs: readonly NotifyMatcherSpec[]): readonly MatcherValidationError[] {
  const out: MatcherValidationError[] = [];
  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    if (!spec) continue;
    const err = validateMatcher(spec, i);
    if (err) out.push(err);
  }
  return out;
}
