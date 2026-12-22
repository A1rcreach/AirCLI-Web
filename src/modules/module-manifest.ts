import type { LucideIcon } from "lucide-react";
import type { Locale, MessageKey } from "../i18n/locale";
import type { OpName } from "../access";
import type { AppScopeKind, RoutePath } from "../routing";

export type NavGroup = "operate" | "edge" | "security" | "observe" | "system" | "develop";

/** 规划占位文案：业务页面实现时移进文案表 */
export type Bilingual = Record<Locale, string>;

export interface PlannedSection {
  title: Bilingual;
  items: readonly Bilingual[];
}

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
  group: NavGroup;
  /** 进入页面需要的读 op；null 表示人人可进（个人页）。无权时导航项仍显示并标注原因，直达显示无权页 */
  requires: OpName | null;
  /** 解析模块内子路径（如详情页）所需的细粒度资源门禁；返回 null 时回退到 requires */
  resolveGate?: (segments: readonly string[]) => { requires: OpName | null; resource?: string } | null;
  /** 规划占位页的信息结构；页面实现后删掉（只有 PlannedPage 读它） */
  sections?: readonly PlannedSection[];
  /** 规划占位页在等的后端批次（如 "S1"），写进占位说明；页面实现后与 sections 一起删掉 */
  waitsFor?: string;
}
