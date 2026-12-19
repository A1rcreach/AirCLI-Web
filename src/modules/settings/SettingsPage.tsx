import { useI18n } from "../../i18n/i18n-context";
import { SessionList } from "../../session/SessionList";
import { PerformanceSettingsPanel } from "../../settings/PerformanceSettingsPanel";
import { SettingsPanel, type SettingsExtraPage } from "../../settings/SettingsPanel";
import type { SettingsSearch } from "./search";

/** /settings/$category：配置面板，外加“个人”组里的“我的登录会话”（/settings/sessions，所有账号都能进，只列、只结束自己的会话）。 */
export function SettingsPage({ category, search }: { category: string; search: SettingsSearch }) {
  const { t } = useI18n();
  const pages: SettingsExtraPage[] = [
    {
      id: "sessions",
      title: t("settings.sessions"),
      content: (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-fg-tertiary">{t("settings.sessions.desc")}</p>
          <SessionList label={t("settings.sessions")} />
        </div>
      ),
    },
    {
      id: "performance",
      title: t("settings.perf.title"),
      content: <PerformanceSettingsPanel />,
    },
  ];
  return <SettingsPanel category={category} scope={search.scope === "system" ? "system" : "account"} pages={pages} />;
}
