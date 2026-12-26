import type { MessageKey } from "../../i18n/locale";
import type { ShellScopeKind } from "../../layout/nav-types";
import type { RoutePath } from "../../navigation";
import { asBrandedRoutePath, type BrandedRoutePath } from "../../primitive/nominal";
import type { NavGroupNode, NavRouteNode, NavScopeChild, NavScopeNode, NavTree } from "./types";

/**
 * 开放封闭导航贡献点注册表（Open-Closed Navigation Contribution Registry）：
 * - 各业务域自声明 NavContribution（归属作用域、确定性排序权重、子节点列表）；
 * - composeNavigationTree 在装配期强制校验贡献 ID 唯一性、作用域存在性、节点 ID 唯一性与静态路径唯一性；
 * - 新增业务域只需追加一份贡献声明并登记，无需修改巨型集中树。
 */

export interface NavScopeDescriptor {
  readonly id: ShellScopeKind;
  readonly order: number;
  readonly titleKey?: MessageKey;
  readonly homePath: RoutePath;
}

export interface NavContribution {
  readonly id: string;
  readonly scope: ShellScopeKind;
  readonly order: number;
  readonly children: readonly NavScopeChild[];
}

export type NavGroupContribution = NavGroupNode;
export type NavItemContribution = NavRouteNode;

export function defineNavContribution<const T extends NavContribution>(contribution: T): T {
  return contribution;
}

function collectStaticRoutes(
  children: readonly NavScopeChild[],
  scopeId: ShellScopeKind,
  seenIds: Set<string>,
  seenPaths: Map<BrandedRoutePath, string>,
): void {
  for (const child of children) {
    if (seenIds.has(child.id)) {
      throw new Error(`导航贡献冲突：作用域 "${scopeId}" 中存在重复节点 ID "${child.id}"`);
    }
    seenIds.add(child.id);

    if (child.kind === "group") {
      for (const route of child.children) {
        if (seenIds.has(route.id)) {
          throw new Error(`导航贡献冲突：作用域 "${scopeId}" 中存在重复路由 ID "${route.id}"`);
        }
        seenIds.add(route.id);
        const branded = asBrandedRoutePath(route.path);
        const prev = seenPaths.get(branded);
        if (prev && prev !== route.id) {
          throw new Error(`导航贡献冲突：路径 "${route.path}" 同时被 "${prev}" 与 "${route.id}" 声明`);
        }
        seenPaths.set(branded, route.id);
      }
    } else {
      const branded = asBrandedRoutePath(child.path);
      const prev = seenPaths.get(branded);
      if (prev && prev !== child.id) {
        throw new Error(`导航贡献冲突：路径 "${child.path}" 同时被 "${prev}" 与 "${child.id}" 声明`);
      }
      seenPaths.set(branded, child.id);
    }
  }
}

export function composeNavigationTree(
  scopes: readonly NavScopeDescriptor[],
  contributions: readonly NavContribution[],
): NavTree {
  const scopeMap = new Map<ShellScopeKind, NavScopeDescriptor>();
  for (const scope of scopes) {
    if (scopeMap.has(scope.id)) {
      throw new Error(`导航作用域重复声明："${scope.id}"`);
    }
    scopeMap.set(scope.id, scope);
  }

  const seenContributionIds = new Set<string>();
  const byScope = new Map<ShellScopeKind, NavContribution[]>();
  for (const scope of scopes) byScope.set(scope.id, []);

  for (const contribution of contributions) {
    if (seenContributionIds.has(contribution.id)) {
      throw new Error(`导航贡献 ID 重复："${contribution.id}"`);
    }
    seenContributionIds.add(contribution.id);
    const bucket = byScope.get(contribution.scope);
    if (!bucket) {
      throw new Error(`导航贡献 "${contribution.id}" 引用了未注册的作用域 "${contribution.scope}"`);
    }
    bucket.push(contribution);
  }

  const sortedScopes = [...scopes].sort((a, b) => a.order - b.order);
  return sortedScopes.map((scope): NavScopeNode => {
    const seenPaths = new Map<BrandedRoutePath, string>();
    const scopeContribs = [...(byScope.get(scope.id) ?? [])].sort((a, b) => a.order - b.order);
    const children: NavScopeChild[] = [];
    const seenIds = new Set<string>();

    for (const contrib of scopeContribs) {
      collectStaticRoutes(contrib.children, scope.id, seenIds, seenPaths);
      children.push(...contrib.children);
    }

    return {
      kind: "scope",
      id: scope.id,
      ...(scope.titleKey ? { titleKey: scope.titleKey } : {}),
      homePath: scope.homePath,
      children,
    };
  });
}
