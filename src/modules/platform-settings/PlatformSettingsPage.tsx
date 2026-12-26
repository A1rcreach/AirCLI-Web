import { AccessFieldset } from "../../domain-ui/access";
import { useI18n } from "../../i18n/i18n-context";
import { ScrollRegion } from "../../layout/ScrollRegion";
import { ListSkeleton } from "../../components/base/Skeleton";
import { projectCatalogByScope, useSettingsState } from "../../settings";
import { SettingList } from "../settings-ui/public";

export interface PlatformSettingsPageProps {
  /** 缺失时动态选中后端目录中的首个系统分类，零硬编码分类名。 */
  readonly category?: string;
}

/**
 * 平台系统设置页（/governance/settings、/governance/settings/$category）：
 * - 严格只消费 scope === "system" 的配置项，整体受 setting.system.set 门控；
 * - 类别导航统一由 AppShell 治理域侧栏承载，与个人设置页保持完全一致的单层结构。
 */
export function PlatformSettingsPage({ category }: PlatformSettingsPageProps) {
  const { t, locale } = useI18n();
  const state = useSettingsState();
  const catalog = state.catalog;

  if (!catalog) {
    return (
      <div className="p-6">
        <ListSkeleton rows={6} label={t("settings.loading")} />
      </div>
    );
  }

  const view = projectCatalogByScope(catalog, "system", locale);
  const activeId = category ?? view.firstCategoryId ?? "";
  const activeGroup = view.categoryById(activeId);
  const items = activeGroup?.items ?? [];
  const title = activeGroup?.label ?? catalog.categories[activeId]?.[locale] ?? activeId;
  const offline = state.status === "offline";

  return (
    <ScrollRegion label={title} id="main-scroll" restorationId={`platform.settings.${activeId}`}>
      <div className="mx-auto w-full max-w-3xl px-5 pb-16 pt-6 animate-view-in narrow:px-8 narrow:pt-8">
        <h1 className="type-headline mb-6 text-fg">{title}</h1>
        {items.length === 0 ? (
          <p className="text-sm text-fg-tertiary">{t("settings.unknownCategory", { category: activeId })}</p>
        ) : (
          <AccessFieldset op="setting.system.set" legend={title}>
            <SettingList items={items} offline={offline} />
          </AccessFieldset>
        )}
      </div>
    </ScrollRegion>
  );
}
