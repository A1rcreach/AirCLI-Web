import type { LucideIcon } from "lucide-react";
import type { RouteParams, RoutePath } from "../navigation";

export type ShellScopeKind = "global" | "host" | "governance" | "account";

/** 单层侧栏项（用于单机工作区、平台治理与个人域的静态分组侧栏，严禁折叠手风琴）。 */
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
  /** 静态分组小标题；省略则作为无标题顶区 */
  title?: string;
  items: readonly NavItem[];
}

/** 全局态极简顶栏导航项（首页 / 大盘 / 平台治理）。 */
export interface GlobalNavItem {
  id: string;
  path: RoutePath;
  title: string;
  active: boolean;
  disabledReason?: string;
}

/** 顶栏多层面包屑单项（由统一声明式导航树纯函数投影生成）。 */
export interface BreadcrumbItem {
  readonly id: string;
  readonly label: string;
  /** 可点击跳转路径；末级当前页或无权访问的中间层省略 to */
  readonly to?: RoutePath;
  readonly params?: RouteParams;
  /** 动态实体尚未加载完成时显示骨架占位 */
  readonly loading?: boolean;
  /** 末级当前页标记（渲染 aria-current="page"） */
  readonly current?: boolean;
}

/** 头像下拉菜单导航项（由统一声明式导航树投影注入，不在 session 层硬编码）。 */
export interface AccountMenuItem {
  readonly id: string;
  readonly to: RoutePath;
  readonly label: string;
  readonly icon: LucideIcon;
}
