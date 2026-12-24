import type { LucideIcon } from "lucide-react";
import type { RouteParams, RoutePath } from "../routing";

export type ShellScopeKind = "global" | "host" | "governance" | "account";

/** 单层侧栏项（用于单机工作区静态分组侧栏与平台治理目录，严禁折叠手风琴）。 */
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

/** 单层静态分组（不可点击、不可折叠的语义分组容器）。 */
export interface NavSection {
  id: string;
  /** 静态分组小标题；省略则作为无标题顶区（如概览与遥测或平铺治理目录） */
  title?: string;
  items: readonly NavItem[];
}

/** 全局态极简顶栏导航项（总览 / 大盘 / 平台治理）。 */
export interface GlobalNavItem {
  id: string;
  path: RoutePath;
  title: string;
  active: boolean;
  disabledReason?: string;
}
