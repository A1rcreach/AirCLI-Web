import type { ReactNode } from "react";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { TabLinks } from "../../components/composite/TabLinks";

export type NodesSection = "fleet" | "tokens" | "sync" | "restore" | "enroll";

/** 多节点共用页框：标题 + 分区导航。 */
export function NodesScaffold({ section, actions, children }: { section: NodesSection; actions?: ReactNode; children: ReactNode }) {
  const { t } = useI18n();
  const title = t("module.nodes");
  return (
    <PageScaffold title={title} description={t("module.nodes.desc")} eyebrow={t("nav.group.operate")} regionLabel={title} actions={actions}>
      <div className="mb-5">
        <TabLinks
          label={t("nodes.sections")}
          tabs={[
            { key: "fleet", label: t("nodes.tab.fleet"), to: "/nodes", current: section === "fleet" },
            { key: "tokens", label: t("nodes.tab.tokens"), to: "/nodes/tokens", current: section === "tokens" },
            { key: "sync", label: t("nodes.tab.sync"), to: "/nodes/sync", current: section === "sync" },
            { key: "restore", label: t("nodes.tab.restore"), to: "/nodes/restore", current: section === "restore" },
            { key: "enroll", label: t("nodes.tab.enroll"), to: "/nodes/enroll", current: section === "enroll" },
          ]}
        />
      </div>
      {children}
    </PageScaffold>
  );
}
