import type { ReactNode } from "react";
import * as m from "motion/react-m";
import { MetricIcon } from "../../components/visual";
import { SPRING_SNAPPY } from "../../primitive/motion";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { TabLinks } from "../../components/composite/TabLinks";
import { SsoAccountsTab } from "./AccountsTab";
import { SsoSessionsTab } from "./SessionsTab";
import { SsoOidcTab } from "./OidcTab";
import { SsoTicketsTab } from "./TicketsTab";

function IsolationNotice() {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-1.5 rounded-md border border-state-info/30 bg-state-info-soft/35 px-2.5 py-1 text-xs text-fg-secondary">
      <MetricIcon kind="security" size="xs" />
      <span className="truncate">{t("sso.isolationNotice")}</span>
    </div>
  );
}

function SsoScaffold({
  title,
  toolbar,
  motionKey,
  children,
}: {
  title: string;
  toolbar?: ReactNode;
  motionKey: string;
  children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <PageScaffold
      title={title}
      description={t("module.sso.desc")}
      eyebrow={t("nav.gov.group.sso")}
      regionLabel={title}
      meta={
        <span className="inline-flex items-center gap-1.5 text-xs text-fg-tertiary">
          <MetricIcon kind="security" tinted size="xs" />
          <span>OIDC / SSO</span>
        </span>
      }
      toolbar={toolbar}
    >
      <m.div key={motionKey} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={SPRING_SNAPPY}>
        {children}
      </m.div>
    </PageScaffold>
  );
}

/** /governance/sso/users（含 ?view=sessions）：业务用户与活跃会话（同一业务用户域，保留路由化 Tab）。 */
export function SsoUsersPage({ view = "accounts" }: { view?: "accounts" | "sessions" }) {
  const { t } = useI18n();
  return (
    <SsoScaffold
      title={t("sso.tab.accounts")}
      motionKey={view}
      toolbar={
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <TabLinks
            label={t("sso.tab.accounts")}
            tabs={[
              { key: "accounts", label: t("sso.tab.accounts"), to: "/governance/sso/users", current: view === "accounts" },
              { key: "sessions", label: t("sso.tab.sessions"), to: "/governance/sso/users", search: { view: "sessions" }, current: view === "sessions" },
            ]}
          />
          <IsolationNotice />
        </div>
      }
    >
      {view === "sessions" ? <SsoSessionsTab /> : <SsoAccountsTab />}
    </SsoScaffold>
  );
}

/** /governance/sso/oidc：OIDC 应用与签名密钥（独立侧栏入口，无跨概念域 Tab）。 */
export function SsoOidcPage() {
  const { t } = useI18n();
  return (
    <SsoScaffold title={t("sso.tab.oidc")} motionKey="oidc" toolbar={<IsolationNotice />}>
      <SsoOidcTab />
    </SsoScaffold>
  );
}

/** /governance/sso/tickets：票据密钥管理（独立侧栏入口，无跨概念域 Tab）。 */
export function SsoTicketsPage() {
  const { t } = useI18n();
  return (
    <SsoScaffold title={t("sso.tab.tickets")} motionKey="tickets" toolbar={<IsolationNotice />}>
      <SsoTicketsTab />
    </SsoScaffold>
  );
}
