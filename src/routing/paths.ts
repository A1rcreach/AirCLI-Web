import type { FileRoutesByTo } from "./routeTree.gen";

/** 生成的路由树里所有可跳转路径的联合类型；清单、链接、深链只能用它。 */
export type RoutePath = keyof FileRoutesByTo;

export type RouteSearch = Record<string, string | number | boolean | readonly string[] | undefined>;
export type RouteParams = Record<string, string>;
