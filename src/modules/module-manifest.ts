import type { LucideIcon } from "lucide-react";
import type { Locale, MessageKey } from "../i18n/locale";
import type { Permission } from "../access/model";
import type { RoutePath } from "../routing";

export type NavGroup = "operate" | "edge" | "security" | "observe" | "system" | "develop";

/** 规划占位文案：业务页面实现时移进文案表 */
export type Bilingual = Record<Locale, string>;

export interface PlannedSection {
  title: Bilingual;
  items: readonly Bilingual[];
}

/** 每个后端模块对应一个前端模块；注册表是导航、命令面板、面包屑的元数据来源。 */
export interface ModuleManifest {
  id: string;
  /** 生成的路由树里的路径；路由结构只在 src/routing/routes/ 定义 */
  path: RoutePath;
  titleKey: MessageKey;
  descriptionKey: MessageKey;
  icon: LucideIcon;
  group: NavGroup;
  /** 进入页面需要的读权限；没有时导航项仍显示，但标注原因 */
  readPermission?: Permission;
  sections: readonly PlannedSection[];
}
