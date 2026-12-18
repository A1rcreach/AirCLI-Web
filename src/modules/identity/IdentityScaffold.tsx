import type { ReactNode } from "react";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { TabLinks } from "../../components/composite/TabLinks";

export type IdentitySection = "accounts" | "roles" | "tokens" | "credentials";

/** 身份和角色三个分区共用的页框：标题 + 分区导航；每个分区是独立地址，详情各自进详情面板。 */
export function IdentityScaffold({ section, actions, children }: { section: IdentitySection; actions?: ReactNode; children: ReactNode }) {
  const { t } = useI18n();
  const title = t("module.identity");
  return (
    <PageScaffold title={title} description={t("module.identity.desc")} eyebrow={t("nav.group.security")} regionLabel={title} actions={actions}>
      <div className="mb-5">
        <TabLinks
          label={t("identity.sections")}
          tabs={[
            { key: "accounts", label: t("identity.accounts"), to: "/identity/accounts", current: section === "accounts" },
            { key: "roles", label: t("identity.roles"), to: "/identity/roles", current: section === "roles" },
            { key: "tokens", label: t("identity.tokens"), to: "/identity/tokens", current: section === "tokens" },
            { key: "credentials", label: t("identity.credentials"), to: "/identity/credentials", current: section === "credentials" },
          ]}
        />
      </div>
      {children}
    </PageScaffold>
  );
}
