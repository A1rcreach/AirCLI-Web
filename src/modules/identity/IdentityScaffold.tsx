import type { ReactNode } from "react";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { MetricIcon } from "../../components/visual";

export type IdentitySection = "accounts" | "roles" | "tokens" | "credentials";

const SECTION_TITLE_KEY = {
  accounts: "nav.gov.identityAccounts",
  roles: "nav.gov.identityRoles",
  tokens: "identity.tokens",
  credentials: "identity.credentials",
} as const;

/**
 * 身份与权限域共用页框：
 * - accounts / roles / tokens / credentials 均为治理侧栏独立入口，不再混装跨概念域 Tab。
 */
export function IdentityScaffold({ section, actions, children }: { section: IdentitySection; actions?: ReactNode; children: ReactNode }) {
  const { t } = useI18n();
  const title = t(SECTION_TITLE_KEY[section]);

  return (
    <PageScaffold
      title={title}
      description={t("module.identity.desc")}
      regionLabel={title}
      meta={
        <span className="inline-flex items-center gap-1.5 text-xs text-fg-tertiary">
          <MetricIcon kind="security" tinted size="xs" />
          <span>{t(("identity." + section) as "identity.accounts")}</span>
        </span>
      }
      actions={actions}
    >
      {children}
    </PageScaffold>
  );
}
