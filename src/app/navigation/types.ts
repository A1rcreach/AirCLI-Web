export type NavNodeKind = "scope" | "group" | "route" | "entity" | "view";

import type { LucideIcon } from "lucide-react";
import type { OpName } from "../../access";
import type { MessageKey } from "../../i18n/locale";
import type { RouteParams, RoutePath } from "../../navigation";
import type { ShellScopeKind } from "../../layout/nav-types";

/**
 * 动态实体类别：用于面包屑实体标签派生与加载态占位。
 * 路由上的动态参数（如 :name / :id / :category）可经实体解析器映射为人类可读名称或骨架占位。
 */
export type NavEntityKind =
  | "service"
  | "site"
  | "certificate"
  | "hostUser"
  | "syncJob"
  | "restoreJob"
  | "account"
  | "role"
  | "credential"
  | "auditEvent"
  | "settingsCategory";

/**
 * 后端动态分类注入槽（用于个人偏好与平台设置的动态分类列表）：
 * 仅挂在 NavGroupNode 上，编译期无静态 path，由投影纯函数结合后端 Catalog 展开为同构路由项。
 */
export interface DynamicCategorySource {
  readonly settingScope: "account" | "system";
  readonly basePath: RoutePath;
  readonly categoryPath: RoutePath;
  readonly moduleId: string;
  readonly fallbackTitleKey: MessageKey;
  readonly requires: OpName | null;
}

/** 投影可见性声明：同一节点可同时声明在顶栏、侧栏、头像菜单与命令面板中的投影位置。 */
export interface NavPlacement {
  readonly globalBar?: boolean;
  readonly sidebar?: boolean;
  readonly accountMenu?: boolean;
  readonly commandPalette?: boolean;
}

/**
 * 视图节点（对象下的子视图，如服务的 logs / metrics / monitoring / x/:panel，或接入向导/令牌）：
 * - 参与路径匹配、权限门卫与面包屑，不出现在侧栏。
 */
export interface NavViewNode<TChildren extends readonly NavSubNode[] = readonly NavSubNode[]> {
  readonly kind: "view";
  readonly id: string;
  /** 相对于父节点匹配路径后的段模式（如 "logs"、"x/:panel"、"new"） */
  readonly segment: string;
  readonly path: RoutePath;
  readonly titleKey: MessageKey;
  readonly moduleId?: string;
  readonly requires?: OpName | null;
  readonly children?: TChildren;
}

/**
 * 实体节点（动态参数对象，如服务 :name、角色 :role、审计 :layer/:seq、设置分类 :category）：
 * - 参与路径匹配、权限门卫与面包屑；可递归挂载子 view / entity。
 */
export interface NavEntityNode<TChildren extends readonly NavSubNode[] = readonly NavSubNode[]> {
  readonly kind: "entity";
  readonly id: string;
  /** 相对于父节点匹配路径后的动态段模式（如 ":name"、":kind/:id"、":layer/:seq"） */
  readonly segmentPattern: string;
  readonly path: RoutePath;
  readonly entityKind: NavEntityKind;
  readonly fallbackTitleKey: MessageKey;
  readonly moduleId?: string;
  readonly requires?: OpName | null;
  /** 可选资源名参数键（如 "name" 供服务级细粒度 RBAC 校验） */
  readonly resourceParam?: string;
  readonly children?: TChildren;
}

export type NavSubNode = NavEntityNode | NavViewNode;

/**
 * 具名路由节点（一等可直达页面入口）：
 * - 承载完整路径、模块归属、权限门卫、图标与多表面投影位置；
 * - children 在类型上支持递归挂载任意深度的 entity / view。
 */
export interface NavRouteNode<TChildren extends readonly NavSubNode[] = readonly NavSubNode[]> {
  readonly kind: "route";
  readonly id: string;
  readonly path: RoutePath;
  /** 相对于作用域前缀的匹配路径（如 "/services"、"/runtimes/docker"、"/identity/roles"；"" 表示作用域根） */
  readonly matchPath: string;
  /** 仅精确匹配（用于作用域根页如 /hosts/$hostId，防止吞掉子路径） */
  readonly exact?: boolean;
  readonly moduleId: string;
  readonly titleKey: MessageKey;
  readonly icon?: LucideIcon;
  readonly requires: OpName | null;
  readonly placement?: NavPlacement;
  readonly children?: TChildren;
}

/**
 * 静态分组容器节点：
 * - 编译期严格禁止 path（path?: never），仅用于侧栏语义分组；
 * - 绝不参与面包屑与路径匹配，无手风琴折叠状态。
 */
export interface NavGroupNode<TChildren extends readonly NavRouteNode[] = readonly NavRouteNode[]> {
  readonly kind: "group";
  readonly id: string;
  readonly path?: never;
  readonly titleKey?: MessageKey;
  readonly dynamicCategories?: DynamicCategorySource;
  readonly children: TChildren;
}

export type NavScopeChild = NavGroupNode | NavRouteNode;

/**
 * 顶层作用域根节点（global / host / governance / account）：
 * - 驱动外壳形态、顶栏锚点与面包屑根项。
 */
export interface NavScopeNode<TChildren extends readonly NavScopeChild[] = readonly NavScopeChild[]> {
  readonly kind: "scope";
  readonly id: ShellScopeKind;
  readonly titleKey?: MessageKey;
  readonly homePath: RoutePath;
  readonly children: TChildren;
}

export type NavNode = NavScopeNode | NavGroupNode | NavRouteNode | NavEntityNode | NavViewNode;

export type NavTree = readonly NavScopeNode[];

/** 路径匹配链上的单个命中节点（严格只包含 route / entity / view，绝不含 group）。 */
export interface MatchedNavNode {
  readonly node: NavRouteNode | NavEntityNode | NavViewNode;
  readonly params: Readonly<Record<string, string>>;
  readonly resolvedPath: RoutePath;
  readonly resolvedParams?: RouteParams;
}

export interface NavMatchResult {
  readonly scope: ShellScopeKind;
  readonly scopeNode: NavScopeNode;
  readonly chain: readonly MatchedNavNode[];
  readonly moduleId: string | undefined;
  readonly requires: OpName | null;
  readonly resource?: string;
}

/** 动态实体名称解析器（未加载时返回 loading: true 以在面包屑渲染骨架占位）。 */
export interface ResolvedEntityLabel {
  readonly label: string;
  readonly loading?: boolean;
}

export type EntityLabelResolver = (
  kind: NavEntityKind,
  params: Readonly<Record<string, string>>,
) => ResolvedEntityLabel | undefined;
