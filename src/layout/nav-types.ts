import type { LucideIcon } from "lucide-react";
import type { RouteParams, RoutePath } from "../routing";

export type ShellScopeKind = "global" | "host" | "governance";

/** 扁平单层侧栏项（用于单机工作区 5 项与平台治理 7 项，严禁二级折叠手风琴）。 */
export interface NavItem {
  id: string;
  path: RoutePath;
  params?: RouteParams;
  exact?: boolean;
  title: string;
  icon: LucideIcon;
  active: boolean;
  disabledReason?: string;
}

/** 全局态极简顶栏导航项（总览 / 大盘 / 平台治理）。 */
export interface GlobalNavItem {
  id: string;
  path: RoutePath;
  title: string;
  active: boolean;
  disabledReason?: string;
}
