import type { ReactNode } from "react";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { TabLinks } from "../../components/composite/TabLinks";

export type NodesSection = "fleet" | "enroll" | "tokens";

/** 平台治理 · 主机接入共用页框：紧凑工作台页头 + 吸顶分区导航（主机名录 / 接入向导 / 加入令牌）。 */
export function NodesScaffold({
  section,
  actions,
  meta,
  toolbarExtra,
  children,
}: {
  section: NodesSection;
  actions?: ReactNode;
  meta?: ReactNode;
  toolbarExtra?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const title = t("module.nodes");
  return (
    <PageScaffold
      title={title}
      description={t("module.nodes.desc")}
      eyebrow={t("nav.global.governance")}
      regionLabel={title}
      actions={actions}
      meta={meta}
      toolbar={
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <TabLinks
            label={t("nodes.sections")}
            tabs={[
              { key: "fleet", label: t("nodes.tab.fleet"), to: "/governance/enroll", current: section === "fleet" },
              { key: "enroll", label: t("nodes.tab.enroll"), to: "/governance/enroll/setup", current: section === "enroll" },
              { key: "tokens", label: t("nodes.tab.tokens"), to: "/governance/enroll/tokens", current: section === "tokens" },
            ]}
          />
          {toolbarExtra ? <div className="flex flex-wrap items-center gap-2">{toolbarExtra}</div> : null}
        </div>
      }
    >
      {children}
    </PageScaffold>
  );
}
