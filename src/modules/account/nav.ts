import {
  Bell,
  Gauge,
  Globe,
  LayoutTemplate,
  List,
  MonitorSmartphone,
  MousePointerClick,
  Palette,
  Puzzle,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";
import type { MessageKey } from "../../i18n/locale";
import type { AccountSection, RoutePath } from "../../routing";
import type { Catalog, SettingLocale } from "../../settings";
import { projectCatalogByScope } from "../../settings";
import type { NavSection } from "../../layout/nav-types";

export interface AccountToolNavEntry {
  readonly id: AccountSection;
  readonly path: RoutePath;
  readonly titleKey: MessageKey;
  readonly icon: LucideIcon;
}

const PREFERENCE_CATEGORY_ICONS: Readonly<Partial<Record<string, LucideIcon>>> = {
  appearance: Palette,
  locale: Globe,
  interaction: MousePointerClick,
  layout: LayoutTemplate,
  notifications: Bell,
  lists: List,
  plugins: Puzzle,
};

function iconForPreferenceCategory(categoryId: string): LucideIcon {
  return PREFERENCE_CATEGORY_ICONS[categoryId] ?? SlidersHorizontal;
}

/** 个人域固定一级工具页面描述表：单点真源，供侧栏、头像下拉菜单与命令面板复用。 */
export const ACCOUNT_TOOL_NAV: readonly AccountToolNavEntry[] = [
  { id: "sessions", path: "/account/sessions", titleKey: "nav.account.sessions", icon: MonitorSmartphone },
  { id: "performance", path: "/account/performance", titleKey: "nav.account.performance", icon: Gauge },
];

export interface BuildAccountNavParams {
  readonly catalog: Catalog | undefined;
  readonly locale: SettingLocale;
  readonly activeSection: AccountSection;
  readonly activeCategory?: string;
  readonly groupLabels: {
    readonly preferences: string;
    readonly account: string;
    readonly settingsFallback: string;
  };
  readonly translate: (key: MessageKey) => string;
}

/** 由后端目录动态生成个人域单层侧栏（个人偏好分类 + 登录会话 / 性能与诊断）。 */
export function buildAccountNavSections({
  catalog,
  locale,
  activeSection,
  activeCategory,
  groupLabels,
  translate,
}: BuildAccountNavParams): NavSection[] {
  const prefItems = catalog
    ? (() => {
        const view = projectCatalogByScope(catalog, "account", locale);
        const current = activeCategory ?? view.firstCategoryId;
        return view.categories.map((cat) => ({
          id: `pref:${cat.id}`,
          path: "/account/settings/$category" as RoutePath,
          params: { category: cat.id },
          exact: true,
          title: cat.label,
          icon: iconForPreferenceCategory(cat.id),
          active: activeSection === "settings" && current === cat.id,
        }));
      })()
    : [
        {
          id: "pref:loading",
          path: "/account/settings" as RoutePath,
          exact: true,
          title: groupLabels.settingsFallback,
          icon: SlidersHorizontal,
          active: activeSection === "settings",
        },
      ];

  return [
    {
      id: "preferences",
      title: groupLabels.preferences,
      items: prefItems,
    },
    {
      id: "tools",
      title: groupLabels.account,
      items: ACCOUNT_TOOL_NAV.map((entry) => ({
        id: entry.id,
        path: entry.path,
        exact: true,
        title: translate(entry.titleKey),
        icon: entry.icon,
        active: activeSection === entry.id,
      })),
    },
  ];
}
