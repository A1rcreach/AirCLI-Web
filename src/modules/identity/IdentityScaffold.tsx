import type { ReactNode } from "react";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { TabLinks } from "../../components/composite/TabLinks";
import { MetricIcon } from "../../components/visual";

export type IdentitySection = "accounts" | "roles" | "tokens" | "credentials";

/**
 * 身份与权限域共用页框：
 * - accounts / roles 同属控制台授权主体域，保留同域 TabLinks；
 * - tokens（API 令牌）与 credentials（凭据与集成）已拆为独立侧栏项，不再渲染跨概念域 Tab。
 */
export function IdentityScaffold({ section, actions, children }: { section: IdentitySection; actions?: ReactNode; children: ReactNode }) {
  const { t } = useI18n();
  const isPrincipals = section === "accounts" || section === "roles";
  const title = isPrincipals
    ? t("nav.gov.identityAccounts")
    : section === "tokens"
      ? t("identity.tokens")
      : t("identity.credentials");

  return (
    <PageScaffold
      title={title}
      description={t("module.identity.desc")}
      eyebrow={t("nav.gov.group.identity")}
      regionLabel={title}
      meta={
        <span className="inline-flex items-center gap-1.5 text-xs text-fg-tertiary">
          <MetricIcon kind="security" tinted size="xs" />
          <span>{t(("identity." + section) as "identity.accounts")}</span>
        </span>
      }
      actions={actions}
      toolbar={
        isPrincipals ? (
          <TabLinks
            label={t("nav.gov.identityAccounts")}
            tabs={[
              { key: "accounts", label: t("identity.accounts"), to: "/governance/identity/accounts", current: section === "accounts" },
              { key: "roles", label: t("identity.roles"), to: "/governance/identity/roles", current: section === "roles" },
            ]}
          />
        ) : undefined
      }
    >
      {children}
    </PageScaffold>
  );
}
