import type { FileRoutesByTo } from "./routeTree.gen";

/** 只在开发模式挂载的路径（见 dev-routes.tsx）；生产构建里不存在。 */
export type DevRoutePath = "/showcase";

/** 生成的路由树里所有可跳转路径，加上开发模式路径；清单、链接、深链只能用它。 */
export type RoutePath = keyof FileRoutesByTo | DevRoutePath;

/** 交给路由库前的收窄：开发路径不在生成的类型里，运行时由 dev-routes 挂载 */
export const toRouterPath = (p: RoutePath) => p as keyof FileRoutesByTo;

export type RouteSearch = Record<string, string | number | boolean | readonly string[] | undefined>;
export type RouteParams = Record<string, string>;
