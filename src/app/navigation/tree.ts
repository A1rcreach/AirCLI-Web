import { NAV_CONTRIBUTIONS, NAV_SCOPES } from "./contributions";
import { composeNavigationTree } from "./registry";
import type { NavTree } from "./types";

/**
 * 全站唯一声明式导航树（Single Source of Truth）：
 * - 由各业务域在 ./contributions/* 中自声明 NavContribution，经 composeNavigationTree 确定性聚合；
 * - 同时驱动：全局顶栏、单机/治理/个人三态侧栏、头像下拉菜单、路径→模块/权限门卫映射、顶栏多层面包屑与命令面板；
 * - group 节点编译期禁止 path，仅做静态不可折叠视觉分组，绝不进入面包屑。
 */
export const NAV_TREE: NavTree = composeNavigationTree(NAV_SCOPES, NAV_CONTRIBUTIONS);
