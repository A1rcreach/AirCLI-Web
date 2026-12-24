import { useI18n } from "../../i18n/i18n-context";
import { ScrollRegion } from "../../layout/ScrollRegion";
import { ListSkeleton } from "../../primitive/loading";
import {
  projectCatalogByScope,
  projectPublicSystemConstraints,
  useSettingsState,
} from "../../settings";
import { SettingList } from "../../settings/SettingList";
import { SoundscapePreference } from "../../settings/SoundscapePreference";

export interface AccountSettingsPageProps {
  /** 缺失时自动选取后端目录中第一个个人偏好分类。 */
  readonly category?: string;
}

/**
 * 个人偏好页（/account/settings、/account/settings/$category）：
 * - 严格只消费 scope === "account" 的配置项，零系统写入分支、零 ?scope 查询参数；
 * - 底部仅以只读方式提示同类别下由管理员统一控制的 public 系统约束；
 * - 类别导航统一由 AppShell 个人域侧栏承载，消除双层侧栏挤压。
 */
export function AccountSettingsPage({ category }: AccountSettingsPageProps) {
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

  const view = projectCatalogByScope(catalog, "account", locale);
  const activeId = category ?? view.firstCategoryId ?? "";
  const activeGroup = view.categoryById(activeId);
  const items = activeGroup?.items ?? [];
  const publicConstraints = activeId ? projectPublicSystemConstraints(catalog, activeId) : [];
  const title = activeGroup?.label ?? catalog.categories[activeId]?.[locale] ?? activeId;
  const offline = state.status === "offline";

  return (
    <ScrollRegion label={title} id="main-scroll" restorationId={`account.settings.${activeId}`}>
      <div className="mx-auto w-full max-w-3xl px-5 pb-16 pt-6 animate-view-in narrow:px-8 narrow:pt-8">
        <p className="type-overline mb-2">{t("settings.group.personal")}</p>
        <h1 className="type-headline mb-6 text-fg">{title}</h1>

        {items.length === 0 && publicConstraints.length === 0 ? (
          <p className="text-sm text-fg-tertiary">{t("settings.unknownCategory", { category: activeId })}</p>
        ) : null}

        {items.length > 0 ? <SettingList items={items} offline={offline} /> : null}

        {activeId === "interaction" ? <SoundscapePreference /> : null}

        {publicConstraints.length > 0 ? (
          <section className="mt-8">
            <p className="type-label mb-2 text-fg-secondary">{t("settings.publicNote")}</p>
            <SettingList items={publicConstraints} offline={offline} readOnly variant="muted" />
          </section>
        ) : null}
      </div>
    </ScrollRegion>
  );
}
