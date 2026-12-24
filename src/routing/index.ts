/**
 * 路由层唯一出口。只有 src/routing/ 能引用 TanStack Router；app-shell、组件和功能模块只用这里的接口。
 * 换路由库只改本目录（实现与 routes/ 下的装配文件）。
 */
export type { RoutePath, RouteParams, RouteSearch } from "./paths";
export { AppLink } from "./AppLink";
export { useNavigation, useRoutePreload, useCurrentRoute, useIsActive, isPathActive, type NavigateTarget } from "./navigation";
export {
  LOCAL_HOST_ID,
  parseAppScope,
  buildHostPath,
  switchHostPath,
  useAppScope,
  useCurrentHostId,
  type AppScope,
  type AppScopeKind,
  type GlobalScope,
  type HostScope,
  type HostSection,
  type GovernanceScope,
  type GovernanceSection,
  type AccountScope,
  type AccountSection,
} from "./scope";
export { buildHref } from "./deep-link";
export { hardNavigate } from "./hard-navigate";
export { scrollRestorationProps } from "./scroll";
