import { useState } from "react";
import * as m from "motion/react-m";
import { MetricIcon } from "../../components/visual";
import { SPRING_SNAPPY } from "../../primitive/motion";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";

export type SsoTab = "accounts" | "sessions" | "oidc" | "tickets";

import { SsoAccountsTab } from "./AccountsTab";
import { SsoSessionsTab } from "./SessionsTab";
import { SsoOidcTab } from "./OidcTab";
import { SsoTicketsTab } from "./TicketsTab";

export function SsoPage({ tab = "accounts" }: { tab?: SsoTab }) {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<SsoTab>(tab);

  const tabs: { key: SsoTab; label: string }[] = [
    { key: "accounts", label: t("sso.tab.accounts") },
    { key: "sessions", label: t("sso.tab.sessions") },
    { key: "oidc", label: t("sso.tab.oidc") },
    { key: "tickets", label: t("sso.tab.tickets") },
  ];

  return (
    <PageScaffold
      title={t("nav.sso")}
      description={t("module.sso.desc")}
      eyebrow={t("nav.global.governance")}
      regionLabel={t("nav.sso")}
      meta={
        <span className="inline-flex items-center gap-1.5 text-xs text-fg-tertiary">
          <MetricIcon kind="security" tinted size="xs" />
          <span>OIDC / SSO</span>
        </span>
      }
      toolbar={
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex w-fit rounded-lg border border-line-subtle bg-inset p-0.5">
            {tabs.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`rounded-md px-3 py-1 text-sm transition-colors ${
                  activeTab === item.key ? "bg-(--card-bg) font-medium text-fg shadow-(--card-shadow)" : "text-fg-tertiary hover:text-fg"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5 rounded-md border border-state-info/30 bg-state-info-soft/35 px-2.5 py-1 text-xs text-fg-secondary">
            <MetricIcon kind="security" size="xs" />
            <span className="truncate">{t("sso.isolationNotice")}</span>
          </div>
        </div>
      }
    >

      <m.div
        key={activeTab}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPRING_SNAPPY}
      >
        {activeTab === "accounts" ? <SsoAccountsTab /> : null}
        {activeTab === "sessions" ? <SsoSessionsTab /> : null}
        {activeTab === "oidc" ? <SsoOidcTab /> : null}
        {activeTab === "tickets" ? <SsoTicketsTab /> : null}
      </m.div>
    </PageScaffold>
  );
}
