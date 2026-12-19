import type { ReactNode } from "react";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { TabLinks } from "../../components/composite/TabLinks";
import { MetricIcon } from "../../components/visual";

export type IdentitySection = "accounts" | "roles" | "tokens" | "credentials";

/** 身份和角色分区共用页框：紧凑页头 + 吸顶分区导航；每个分区是独立地址，详情各自进工作区。 */
export function IdentityScaffold({ section, actions, children }: { section: IdentitySection; actions?: ReactNode; children: ReactNode }) {
  const { t } = useI18n();
  const title = t("module.identity");
  return (
    <PageScaffold
      title={title}
      description={t("module.identity.desc")}
      eyebrow={t("nav.global.governance")}
      regionLabel={title}
      meta={
        <span className="inline-flex items-center gap-1.5 text-xs text-fg-tertiary">
          <MetricIcon kind="security" tinted size="xs" />
          <span>{t(("identity." + section) as "identity.accounts")}</span>
        </span>
      }
      actions={actions}
      toolbar={
        <TabLinks
          label={t("identity.sections")}
          tabs={[
            { key: "accounts", label: t("identity.accounts"), to: "/governance/identity/accounts", current: section === "accounts" },
            { key: "roles", label: t("identity.roles"), to: "/governance/identity/roles", current: section === "roles" },
            { key: "tokens", label: t("identity.tokens"), to: "/governance/identity/tokens", current: section === "tokens" },
            { key: "credentials", label: t("identity.credentials"), to: "/governance/identity/credentials", current: section === "credentials" },
          ]}
        />
      }
    >
      {children}
    </PageScaffold>
  );
}
