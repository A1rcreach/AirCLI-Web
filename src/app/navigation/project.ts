import {
  Bell,
  Globe,
  LayoutTemplate,
  List,
  MousePointerClick,
  Palette,
  Puzzle,
  Shield,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";
import type { OpName } from "../../access";
import type { MessageKey } from "../../i18n/locale";
import type {
  AccountMenuItem,
  BreadcrumbItem,
  GlobalNavItem,
  NavItem,
  NavSection,
  ShellScopeKind,
} from "../../layout/nav-types";
import { type AppScope, type RouteParams, type RoutePath } from "../../navigation";
import { LOCAL_HOST_ID } from "../../primitive/local-host";
import { projectCatalogByScope, type Catalog, type SettingLocale } from "../../settings";
import { NAV_TREE } from "./tree";
import type {
  EntityLabelResolver,
  MatchedNavNode,
  NavEntityNode,
  NavGroupNode,
  NavMatchResult,
  NavRouteNode,
  NavScopeNode,
  NavSubNode,
  NavTree,
  NavViewNode,
} from "./types";

const SETTING_CATEGORY_ICONS: Readonly<Partial<Record<string, LucideIcon>>> = {
  appearance: Palette,
  locale: Globe,
  interaction: MousePointerClick,
  layout: LayoutTemplate,
  notifications: Bell,
  lists: List,
  plugins: Puzzle,
  security: Shield,
};

function iconForSettingCategory(categoryId: string): LucideIcon {
  return SETTING_CATEGORY_ICONS[categoryId] ?? SlidersHorizontal;
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function findScopeNode(tree: NavTree, kind: ShellScopeKind): NavScopeNode {
  const found = tree.find((s) => s.id === kind);
  if (!found) throw new Error(`Missing NavScopeNode for scope "${kind}"`);
  return found;
}

/** 收集某个作用域下全部静态路由节点（展平 group，group 自身永不参与路由或面包屑匹配）。 */
export function collectScopeRoutes(scopeNode: NavScopeNode): NavRouteNode[] {
  const out: NavRouteNode[] = [];
  for (const child of scopeNode.children) {
    if (child.kind === "route") out.push(child);
    else if (child.kind === "group") out.push(...child.children);
  }
  return out;
}

/** 收集整棵导航树的全部路由节点（供架构守卫与单测遍历校验）。 */
export function collectAllRoutes(tree: NavTree = NAV_TREE): NavRouteNode[] {
  return tree.flatMap((scope) => collectScopeRoutes(scope));
}

function splitPath(p: string): string[] {
  return p.split("/").filter(Boolean);
}

function matchPatternSegments(
  pattern: string,
  segments: readonly string[],
): { consumed: number; params: Record<string, string> } | null {
  const patParts = splitPath(pattern);
  if (patParts.length === 0 || segments.length < patParts.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < patParts.length; i++) {
    const pat = patParts[i];
    const seg = segments[i];
    if (pat === undefined || seg === undefined) return null;
    if (pat.startsWith(":")) {
      params[pat.slice(1)] = safeDecode(seg);
    } else if (pat !== seg) {
      return null;
    }
  }
  return { consumed: patParts.length, params };
}

function matchChildrenRecursive(
  children: readonly NavSubNode[] | undefined,
  remaining: readonly string[],
  accumulatedParams: Readonly<Record<string, string>>,
  chain: MatchedNavNode[],
): void {
  if (!children || children.length === 0 || remaining.length === 0) return;

  // 静态 view 优先于动态 entity（确保 /services/new 与 /services/adopt 优先于 /services/$name）
  const views: NavViewNode[] = [];
  const entities: NavEntityNode[] = [];
  for (const child of children) {
    if (child.kind === "view") views.push(child);
    else entities.push(child);
  }

  for (const view of views) {
    const m = matchPatternSegments(view.segment, remaining);
    if (!m) continue;
    const nextParams = { ...accumulatedParams, ...m.params };
    chain.push({
      node: view,
      params: nextParams,
      resolvedPath: view.path,
      resolvedParams: Object.keys(nextParams).length > 0 ? (nextParams as RouteParams) : undefined,
    });
    matchChildrenRecursive(view.children, remaining.slice(m.consumed), nextParams, chain);
    return;
  }

  for (const entity of entities) {
    const m = matchPatternSegments(entity.segmentPattern, remaining);
    if (!m) continue;
    const nextParams = { ...accumulatedParams, ...m.params };
    chain.push({
      node: entity,
      params: nextParams,
      resolvedPath: entity.path,
      resolvedParams: Object.keys(nextParams).length > 0 ? (nextParams as RouteParams) : undefined,
    });
    matchChildrenRecursive(entity.children, remaining.slice(m.consumed), nextParams, chain);
    return;
  }
}

/**
 * 单一路径匹配纯函数：取代旧 findModuleByPath 手写 if/else 与 AppFrame 零散权限覆写。
 * 返回作用域、有序匹配链（仅 route/entity/view，绝无 group）、归属模块 ID 与最精确权限门卫。
 */
export function matchNavPath(pathname: string, tree: NavTree = NAV_TREE): NavMatchResult {
  const parts = splitPath(pathname);
  let scope: ShellScopeKind = "global";
  let baseParams: Record<string, string> = {};
  let subSegments: string[] = parts;

  if (parts[0] === "hosts" && parts[1]) {
    scope = "host";
    baseParams = { hostId: safeDecode(parts[1]) };
    subSegments = parts.slice(2);
  } else if (parts[0] === "governance") {
    scope = "governance";
    subSegments = parts.slice(1);
  } else if (parts[0] === "account") {
    scope = "account";
    subSegments = parts.slice(1);
  }

  const scopeNode = findScopeNode(tree, scope);
  const routes = collectScopeRoutes(scopeNode);

  // 按匹配段数降序排序，最具体的前缀优先命中
  const sorted = [...routes].sort((a, b) => splitPath(b.matchPath).length - splitPath(a.matchPath).length);
  const chain: MatchedNavNode[] = [];

  for (const route of sorted) {
    const rSegs = splitPath(route.matchPath);
    if (rSegs.length === 0) {
      if (route.exact && subSegments.length > 0) continue;
      chain.push({
        node: route,
        params: baseParams,
        resolvedPath: route.path,
        resolvedParams: Object.keys(baseParams).length > 0 ? (baseParams as RouteParams) : undefined,
      });
      matchChildrenRecursive(route.children, subSegments, baseParams, chain);
      break;
    }
    if (subSegments.length < rSegs.length) continue;
    if (!rSegs.every((seg, i) => subSegments[i] === seg)) continue;
    if (route.exact && subSegments.length !== rSegs.length) continue;
    chain.push({
      node: route,
      params: baseParams,
      resolvedPath: route.path,
      resolvedParams: Object.keys(baseParams).length > 0 ? (baseParams as RouteParams) : undefined,
    });
    matchChildrenRecursive(route.children, subSegments.slice(rSegs.length), baseParams, chain);
    break;
  }

  // 从叶到根收敛 moduleId、requires 与 resource
  let moduleId: string | undefined;
  let requires: OpName | null = null;
  let requiresResolved = false;
  let resource: string | undefined;

  for (let i = chain.length - 1; i >= 0; i--) {
    const entry = chain[i];
    if (!entry) continue;
    const { node, params } = entry;
    if (!moduleId) {
      if (node.kind === "route") moduleId = node.moduleId;
      else if (node.moduleId) moduleId = node.moduleId;
    }
    if (!resource && node.kind === "entity" && node.resourceParam) {
      resource = params[node.resourceParam];
    }
    if (!requiresResolved) {
      // 审计 exec 层子路径特化权限
      if (node.kind === "entity" && node.entityKind === "auditEvent" && params.layer === "exec") {
        requires = "audit.exec.list";
        requiresResolved = true;
      } else if (node.kind === "route") {
        requires = node.requires;
        requiresResolved = true;
      } else if (node.requires !== undefined) {
        requires = node.requires;
        requiresResolved = true;
      }
    }
  }

  return { scope, scopeNode, chain, moduleId, requires, resource };
}

export interface GlobalNavProjectionContext {
  readonly pathname: string;
  readonly translate: (key: MessageKey) => string;
  readonly navDenial: (op: OpName | null) => string | undefined;
}

/** 投影全局态顶栏主导航（替代旧 GLOBAL_NAV）。 */
export function projectGlobalNav(ctx: GlobalNavProjectionContext, tree: NavTree = NAV_TREE): GlobalNavItem[] {
  const globalScope = findScopeNode(tree, "global");
  const routes = collectScopeRoutes(globalScope).filter((r) => r.placement?.globalBar);
  return routes.map((route) => {
    const active =
      route.matchPath === "/governance"
        ? ctx.pathname === "/governance" || ctx.pathname.startsWith("/governance/")
        : ctx.pathname === route.matchPath || ctx.pathname.startsWith(route.matchPath + "/");
    return {
      id: route.id,
      path: route.path,
      title: ctx.translate(route.titleKey),
      active,
      disabledReason: ctx.navDenial(route.requires),
    };
  });
}

export interface SidebarProjectionContext {
  readonly pathname: string;
  readonly scope: AppScope;
  readonly translate: (key: MessageKey) => string;
  readonly navDenial: (op: OpName | null) => string | undefined;
  readonly catalog: Catalog | undefined;
  readonly locale: SettingLocale;
}

/** 投影单机 / 治理 / 个人三态侧栏分组（替代旧 HOST_NAV_SECTIONS / GOVERNANCE_NAV_SECTIONS / buildAccountNavSections）。 */
export function projectSidebarSections(ctx: SidebarProjectionContext, tree: NavTree = NAV_TREE): NavSection[] {
  if (ctx.scope.kind === "global") return [];
  const scopeNode = findScopeNode(tree, ctx.scope.kind);
  const matched = matchNavPath(ctx.pathname, tree);
  const matchedRouteId = matched.chain[0]?.node.kind === "route" ? matched.chain[0].node.id : undefined;

  const groups = scopeNode.children.filter((c): c is NavGroupNode => c.kind === "group");
  const hostParams: RouteParams | undefined =
    ctx.scope.kind === "host" ? { hostId: ctx.scope.hostId } : undefined;

  return groups.map((group) => {
    const items: NavItem[] = [];

    if (group.dynamicCategories) {
      const dyn = group.dynamicCategories;
      const disabledReason = ctx.navDenial(dyn.requires);
      const isSettingsActive =
        (ctx.scope.kind === "account" && ctx.scope.section === "settings") ||
        (ctx.scope.kind === "governance" && ctx.scope.section === "settings");
      const activeCategory =
        ctx.scope.kind === "account" && ctx.scope.section === "settings"
          ? ctx.scope.category
          : ctx.scope.kind === "governance" && ctx.scope.section === "settings"
            ? ctx.scope.category
            : undefined;

      if (ctx.catalog) {
        const view = projectCatalogByScope(ctx.catalog, dyn.settingScope, ctx.locale);
        const effectiveActive = activeCategory ?? view.firstCategoryId;
        for (const cat of view.categories) {
          items.push({
            id: `${group.id}:${cat.id}`,
            path: dyn.categoryPath,
            params: { category: cat.id },
            exact: true,
            title: cat.label,
            icon: iconForSettingCategory(cat.id),
            active: isSettingsActive && effectiveActive === cat.id,
            disabledReason,
          });
        }
      } else {
        items.push({
          id: `${group.id}:loading`,
          path: dyn.basePath,
          exact: true,
          title: ctx.translate(dyn.fallbackTitleKey),
          icon: SlidersHorizontal,
          active: isSettingsActive,
          disabledReason,
        });
      }
    }

    for (const route of group.children) {
      if (!route.placement?.sidebar) continue;
      if (!route.icon) continue;
      items.push({
        id: route.id,
        path: route.path,
        params: hostParams,
        exact: route.exact,
        title: ctx.translate(route.titleKey),
        icon: route.icon,
        active: matchedRouteId === route.id,
        disabledReason: ctx.navDenial(route.requires),
      });
    }

    return {
      id: group.id,
      title: group.titleKey ? ctx.translate(group.titleKey) : undefined,
      items,
    };
  });
}

export interface AccountMenuProjectionContext {
  readonly translate: (key: MessageKey) => string;
}

/** 投影头像下拉菜单快捷入口（替代旧 AccountMenu.tsx 内硬编码的 ACCOUNT_NAV_MENU_ITEMS）。 */
export function projectAccountMenu(ctx: AccountMenuProjectionContext, tree: NavTree = NAV_TREE): AccountMenuItem[] {
  const accountScope = findScopeNode(tree, "account");
  return collectScopeRoutes(accountScope)
    .filter((r) => r.placement?.accountMenu && r.icon)
    .map((route) => ({
      id: route.id,
      to: route.path,
      label: ctx.translate(route.titleKey),
      icon: route.icon ?? SlidersHorizontal,
    }));
}

export interface BreadcrumbProjectionContext {
  readonly translate: (key: MessageKey) => string;
  readonly navDenial: (op: OpName | null) => string | undefined;
  readonly catalog?: Catalog;
  readonly locale?: SettingLocale;
  readonly resolveEntity?: EntityLabelResolver;
}

function defaultEntityLabel(
  node: NavEntityNode,
  params: Readonly<Record<string, string>>,
  ctx: BreadcrumbProjectionContext,
): { label: string; loading?: boolean } {
  const custom = ctx.resolveEntity?.(node.entityKind, params);
  if (custom) return custom;

  if (node.entityKind === "settingsCategory") {
    const catId = params.category ?? "";
    if (!ctx.catalog) return { label: catId || ctx.translate(node.fallbackTitleKey), loading: true };
    const locale = ctx.locale ?? "zh-CN";
    const localized = ctx.catalog.categories[catId]?.[locale];
    return { label: localized ?? (catId || ctx.translate(node.fallbackTitleKey)) };
  }
  if (node.entityKind === "auditEvent") {
    const layer = params.layer ?? "";
    const seq = params.seq ?? "";
    return { label: layer && seq ? `${layer} #${seq}` : ctx.translate(node.fallbackTitleKey) };
  }
  if (node.entityKind === "credential") {
    const id = params.id ?? "";
    const kind = params.kind ?? "";
    return { label: id || kind || ctx.translate(node.fallbackTitleKey) };
  }
  const direct = params.name ?? params.account ?? params.role ?? params.id ?? "";
  return { label: direct || ctx.translate(node.fallbackTitleKey) };
}

/**
 * 投影顶栏多层面包屑（替代旧 Topbar.tsx 的 SCOPE_BREADCRUMB_TITLE）：
 * - 全局态返回空数组；
 * - 单机态从 HostSwitcher 之后展开：路由 → 实体 → 子视图；
 * - 治理/个人态从作用域根展开完整层级；
 * - 无权访问的中间层级自动降级为不可点击文本，防止死链与越权引导。
 */
export function projectBreadcrumbs(
  pathname: string,
  ctx: BreadcrumbProjectionContext,
  tree: NavTree = NAV_TREE,
): BreadcrumbItem[] {
  const matched = matchNavPath(pathname, tree);
  if (matched.scope === "global") return [];

  const raw: {
    id: string;
    label: string;
    to?: RoutePath;
    params?: RouteParams;
    loading?: boolean;
    requires?: OpName | null;
  }[] = [];

  // 治理态与个人态带作用域根锚点
  if (matched.scopeNode.titleKey) {
    raw.push({
      id: `scope:${matched.scope}`,
      label: ctx.translate(matched.scopeNode.titleKey),
      to: matched.scopeNode.homePath,
      requires: null,
    });
  }

  for (const entry of matched.chain) {
    const { node, params, resolvedPath, resolvedParams } = entry;
    if (node.kind === "route") {
      // 个人域下 /account/settings/$category 避免「个人设置 › 个人偏好 › 外观」重复，直接「个人设置 › 外观」
      if (node.id === "account:settings" && matched.chain.length > 1) continue;
      raw.push({
        id: node.id,
        label: ctx.translate(node.titleKey),
        to: resolvedPath,
        params: resolvedParams,
        requires: node.requires,
      });
    } else if (node.kind === "entity") {
      const resolved = defaultEntityLabel(node, params, ctx);
      raw.push({
        id: `${node.id}:${resolved.label}`,
        label: resolved.label,
        to: resolvedPath,
        params: resolvedParams,
        loading: resolved.loading,
        requires: node.requires,
      });
    } else {
      const label = params.panel ? params.panel : ctx.translate(node.titleKey);
      raw.push({
        id: `${node.id}:${params.panel ?? ""}`,
        label,
        to: resolvedPath,
        params: resolvedParams,
        requires: node.requires,
      });
    }
  }

  // 若个人设置停在索引页 /account/settings（未带 $category），补齐默认激活的第一个分类名
  if (
    (matched.chain.length === 1 && matched.chain[0]?.node.id === "account:settings") ||
    (matched.chain.length === 1 && matched.chain[0]?.node.id === "gov:settings")
  ) {
    const isGov = matched.chain[0].node.id === "gov:settings";
    if (ctx.catalog) {
      const view = projectCatalogByScope(ctx.catalog, isGov ? "system" : "account", ctx.locale ?? "zh-CN");
      const first = view.categories[0];
      if (first) {
        if (!isGov && raw.length === 2 && raw[1]?.id === "account:settings") {
          raw.pop();
        }
        raw.push({
          id: `${matched.chain[0].node.id}:default:${first.id}`,
          label: first.label,
        });
      }
    }
  }

  return raw.map((item, idx) => {
    const isLast = idx === raw.length - 1;
    const denied = item.requires ? Boolean(ctx.navDenial(item.requires)) : false;
    return {
      id: item.id,
      label: item.label,
      to: isLast || denied ? undefined : item.to,
      params: isLast || denied ? undefined : item.params,
      loading: item.loading,
      current: isLast,
    };
  });
}

export interface ProjectedNavCommand {
  readonly id: string;
  readonly scope: ShellScopeKind;
  readonly moduleId: string;
  readonly path: RoutePath;
  readonly params?: RouteParams;
  readonly title: string;
  readonly icon?: LucideIcon;
  readonly disabledReason?: string;
}

/** 投影命令面板导航项（替代 ShellCommands 中散落手写的导航条目）。 */
export function projectNavCommands(
  ctx: {
    readonly activeHostId: string;
    readonly translate: (key: MessageKey) => string;
    readonly navDenial: (op: OpName | null) => string | undefined;
  },
  tree: NavTree = NAV_TREE,
): ProjectedNavCommand[] {
  const out: ProjectedNavCommand[] = [];
  for (const scopeNode of tree) {
    const routes = collectScopeRoutes(scopeNode).filter((r) => r.placement?.commandPalette);
    for (const route of routes) {
      out.push({
        id: route.id,
        scope: scopeNode.id,
        moduleId: route.moduleId,
        path: route.path,
        params: scopeNode.id === "host" ? { hostId: ctx.activeHostId || LOCAL_HOST_ID } : undefined,
        title: ctx.translate(route.titleKey),
        icon: route.icon,
        disabledReason: ctx.navDenial(route.requires),
      });
    }
  }
  return out;
}
