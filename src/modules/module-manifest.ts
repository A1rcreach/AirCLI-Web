import type { LucideIcon } from "lucide-react";
import type { MessageKey } from "../i18n/locale";
import type { OpName } from "../access";
import type { AppScopeKind, RoutePath } from "../routing";

/** 每个后端模块对应一个前端模块；注册表是导航、命令面板与权限门卫的元数据来源。 */
export interface ModuleManifest {
  id: string;
  /** 所属作用域：global（全局态势）、host（单机工作区）、governance（平台治理） */
  scope: AppScopeKind;
  /** 生成的路由树里的路径；路由结构只在 src/routing/routes/ 定义 */
  path: RoutePath;
  titleKey: MessageKey;
  descriptionKey: MessageKey;
  icon: LucideIcon;
  /** 进入页面需要的读 op；null 表示人人可进（个人页）。无权时导航项仍显示并标注原因，直达显示无权页 */
  requires: OpName | null;
  /** 解析模块内子路径（如详情页、同模块多路由）所需的细粒度门禁；返回 null 时回退到 requires */
  resolveGate?: (segments: readonly string[]) => { requires: OpName | null; resource?: string } | null;
}
