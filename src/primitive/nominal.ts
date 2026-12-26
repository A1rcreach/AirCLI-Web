import { THEMES, type ThemeName } from "./theme/names";
import { includesLiteral } from "./includes-literal";

/**
 * 不可伪造的名义品牌类型系统（Branded Nominal Types）：
 * - 基于 unique symbol 在编译期隔离不同业务域的裸 string 标识符（如 HostId vs ServiceId vs ThemeId）；
 * - 零运行时包装开销：运行时依然是普通原始值，且 `Brand<string, Tag> extends string`，消费端自然兼容；
 * - 仅经 createBrand / 解析器收口，杜绝全仓裸 string 跨领域混传。
 */
declare const BRAND_SYMBOL: unique symbol;

export type Brand<T, Tag extends string> = T & { readonly [BRAND_SYMBOL]: Tag };

export type Unbrand<T> = T extends Brand<infer U, string> ? U : T;

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export interface BrandCodec<T, Tag extends string> {
  readonly tag: Tag;
  is(value: unknown): value is Brand<T, Tag>;
  parse(value: T): Brand<T, Tag>;
  tryParse(value: unknown): Brand<T, Tag> | null;
}

/** 创建字符串名义品牌编解码器（带运行时不变量校验）。 */
export function createBrand<Tag extends string>(
  tag: Tag,
  predicate: (value: string) => boolean = isNonEmptyString,
): BrandCodec<string, Tag> {
  const is = (value: unknown): value is Brand<string, Tag> =>
    typeof value === "string" && predicate(value);

  const parse = (value: string): Brand<string, Tag> => {
    if (!is(value)) {
      throw new Error(`无效的 ${tag}: ${JSON.stringify(value)}`);
    }
    return value;
  };

  const tryParse = (value: unknown): Brand<string, Tag> | null =>
    is(value) ? value : null;

  return { tag, is, parse, tryParse };
}

/** 主机 / 节点唯一标识（如 "local" 或远端 Spoke node_id）。 */
export type HostId = Brand<string, "HostId">;
export const hostIdCodec = createBrand("HostId");
export const isHostId = hostIdCodec.is;
export const asHostId = hostIdCodec.parse;
export const tryHostId = hostIdCodec.tryParse;

/** 服务唯一标识。 */
export type ServiceId = Brand<string, "ServiceId">;
export const serviceIdCodec = createBrand("ServiceId");
export const isServiceId = serviceIdCodec.is;
export const asServiceId = serviceIdCodec.parse;
export const tryServiceId = serviceIdCodec.tryParse;

/** 会话唯一标识。 */
export type SessionId = Brand<string, "SessionId">;
export const sessionIdCodec = createBrand("SessionId");
export const isSessionId = sessionIdCodec.is;
export const asSessionId = sessionIdCodec.parse;
export const trySessionId = sessionIdCodec.tryParse;

/** 规范化路由路径（必须以 "/" 开头）。 */
export type BrandedRoutePath = Brand<string, "RoutePath">;
export const routePathCodec = createBrand(
  "RoutePath",
  (v) => v.length > 0 && v.startsWith("/"),
);
export const isBrandedRoutePath = routePathCodec.is;
export const asBrandedRoutePath = routePathCodec.parse;
export const tryBrandedRoutePath = routePathCodec.tryParse;

/** 主题名义标识（运行时严格校验属于 THEMES 枚举集合）。 */
export type ThemeId = Brand<ThemeName, "ThemeId">;

export function isThemeId(value: unknown): value is ThemeId {
  return includesLiteral(THEMES, value);
}

export function asThemeId(value: ThemeName): ThemeId {
  if (!isThemeId(value)) {
    throw new Error(`无效的 ThemeId: ${JSON.stringify(value)}`);
  }
  return value;
}

export function tryThemeId(value: unknown): ThemeId | null {
  return isThemeId(value) ? value : null;
}
