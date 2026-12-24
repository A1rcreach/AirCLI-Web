import { clsx } from "clsx";
import { AccessFieldset } from "../../access/ui";
import { useI18n } from "../../i18n/i18n-context";
import { ScrollRegion } from "../../layout/ScrollRegion";
import { ListSkeleton } from "../../primitive/loading";
import { AppLink } from "../../routing";
import { projectCatalogByScope, useSettingsState } from "../../settings";
import { SettingList } from "../../settings/SettingList";

export interface SystemSettingsPageProps {
  /** 缺失时动态选中后端目录中的首个系统分类，零硬编码分类名。 */
  readonly category?: string;
}

/**
 * 平台系统设置页（/governance/settings、/governance/settings/$category）：
 * - 严格只消费 scope === "system" 的配置项，整体受 setting.system.set 门控；
 * - 零个人偏好分支、零 ?scope 查询参数、零 extraPages 补丁。
 */
export function SystemSettingsPage({ category }: SystemSettingsPageProps) {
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
    <div className="flex min-h-0 flex-1 flex-col compact:flex-row">
      <nav
        aria-label={t("module.settings")}
        className="flex shrink-0 flex-col border-b border-line-subtle bg-surface/35 compact:w-56 compact:border-b-0 compact:border-r"
      >
        <ScrollRegion axis="both" className="flex gap-2 px-4 py-2.5 compact:block compact:p-3" restorationId="system.settings.categories">
          <p className="type-overline hidden compact:mb-1.5 compact:block compact:px-2">{t("settings.group.system")}</p>
          <ul className="flex gap-1 compact:flex-col compact:gap-0.5">
            {view.categories.map((cat) => {
              const active = cat.id === activeId;
              return (
                <li key={cat.id}>
                  <AppLink
                    to="/governance/settings/$category"
                    params={{ category: cat.id }}
                    exact
                    aria-current={active ? "page" : undefined}
                    className={clsx(
                      "relative flex h-9 items-center whitespace-nowrap rounded-md px-3 text-sm transition-[background-color,color,box-shadow] duration-fast narrow:h-8 compact:px-2",
                      active
                        ? "bg-(--sidebar-item-bg-active) text-fg shadow-(--sidebar-item-shadow-active) compact:before:absolute compact:before:inset-y-2 compact:before:-left-3 compact:before:w-0.5 compact:before:rounded-full compact:before:bg-accent"
                        : "text-fg-secondary hover:bg-(--sidebar-item-bg-hover) hover:text-fg",
                    )}
                  >
                    <span
                      aria-hidden
                      className={clsx(
                        "absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full bg-accent transition-opacity",
                        active ? "opacity-100" : "opacity-0",
                      )}
                    />
                    {cat.label}
                  </AppLink>
                </li>
              );
            })}
          </ul>
        </ScrollRegion>
      </nav>

      <ScrollRegion label={title} id="main-scroll" restorationId={`system.settings.${activeId}`}>
        <div className="mx-auto w-full max-w-3xl px-5 pb-16 pt-6 animate-view-in narrow:px-8 narrow:pt-8">
          <p className="type-overline mb-2">{t("settings.group.system")}</p>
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
    </div>
  );
}
