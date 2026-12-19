import { Link } from "@tanstack/react-router";
import type { AriaAttributes, ReactNode } from "react";
import { isPathActive, useCurrentRoute } from "./navigation";
import { toRouterPath, type RouteParams, type RoutePath, type RouteSearch } from "./paths";

interface LinkState {
  isActive: boolean;
}

interface AppLinkProps extends AriaAttributes {
  to: RoutePath;
  params?: RouteParams;
  search?: RouteSearch;
  /** 只在完全相同的路径上算作当前项；默认前缀匹配（父级导航项在子路由上也高亮） */
  exact?: boolean;
  className?: string | ((state: LinkState) => string);
  children: ReactNode | ((state: LinkState) => ReactNode);
}

function resolvePath(to: RoutePath, params?: RouteParams): string {
  if (!params) return to;
  return to.replace(/\$([A-Za-z_]+)/g, (match, name: string) => {
    const val = params[name];
    return val === undefined ? match : encodeURIComponent(val);
  });
}

/** 受类型检查的链接：当前项带 aria-current="page"。外框与模块只用它，不直接用路由库的 Link。 */
export function AppLink({ to, params, search, exact = false, className, children, ...aria }: AppLinkProps) {
  const { pathname } = useCurrentRoute();
  const isActive = isPathActive(pathname, resolvePath(to, params), exact);
  return (
    <Link
      to={toRouterPath(to)}
      params={params as never}
      search={search as never}
      aria-current={isActive ? "page" : undefined}
      // 当前项只由 isPathActive 决定：路由库自己的模糊匹配会给父路径链接也挂上 aria-current（标签栏里出现两个“当前”）
      activeOptions={{ exact: true, includeSearch: false }}
      activeProps={{}}
      className={typeof className === "function" ? className({ isActive }) : className}
      {...aria}
    >
      {typeof children === "function" ? children({ isActive }) : children}
    </Link>
  );
}
