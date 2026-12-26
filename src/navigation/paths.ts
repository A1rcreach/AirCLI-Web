import { asBrandedRoutePath, type BrandedRoutePath } from "../primitive/nominal";

/** 只在开发模式挂载的路径（见 src/routing/dev-routes.tsx）；生产构建里不存在。 */
export type DevRoutePath = "/showcase";

/**
 * 路由路径注册表（开放封闭原则 / Declaration Merging）：
 * - L2 导航层只定义契约，绝不反向依赖 L4 路由树；
 * - L4 src/routing/register-paths.ts 通过 module augmentation 将 TanStack Router 生成的 FileRoutesByTo 合并进来。
 */
export interface RegisteredRoutePaths {
  "/showcase": true;
}

/** 所有可跳转路径：由生成的路由树路径与开发模式路径组成；清单、链接、深链只能用它。 */
export type RoutePath = keyof RegisteredRoutePaths | DevRoutePath;

/** 交给路由库前的收窄：导航原语统一由本函数收敛类型断言。 */
export const toRouterPath = (p: RoutePath): never => p as never;

export type RouteSearch = Record<string, string | number | boolean | readonly string[] | undefined>;
export type RouteParams = Record<string, string>;

/** 将已注册路由字面量转为名义 BrandedRoutePath。 */
export const toBrandedRoutePath = (p: RoutePath): BrandedRoutePath => asBrandedRoutePath(p);
export type { BrandedRoutePath };
