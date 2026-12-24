import { useI18n } from "../../i18n/i18n-context";
import { ScrollRegion } from "../../layout/ScrollRegion";
import { SessionList } from "../../session/SessionList";

/** 个人登录会话一级页面（/account/sessions）：只列、只结束当前登录账号自己的会话。 */
export function AccountSessionsPage() {
  const { t } = useI18n();
  const title = t("settings.sessions");

  return (
    <ScrollRegion label={title} id="main-scroll" restorationId="account.sessions">
      <div className="mx-auto w-full max-w-3xl px-5 pb-16 pt-6 animate-view-in narrow:px-8 narrow:pt-8">
        <p className="type-overline mb-2">{t("nav.account.group.security")}</p>
        <h1 className="type-headline mb-2 text-fg">{title}</h1>
        <p className="mb-6 text-sm text-fg-tertiary">{t("settings.sessions.desc")}</p>
        <SessionList label={title} />
      </div>
    </ScrollRegion>
  );
}
