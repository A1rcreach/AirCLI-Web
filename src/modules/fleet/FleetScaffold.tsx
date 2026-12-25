import type { ReactNode } from "react";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { PageScaffold } from "../../layout/PageScaffold";

export type FleetSection = "directory" | "setup" | "tokens";

const SECTION_KEYS: Record<FleetSection, { title: MessageKey; description: MessageKey }> = {
  directory: { title: "nav.gov.fleetDirectory", description: "nodes.fleet.desc" },
  setup: { title: "nav.gov.enrollSetup", description: "nodes.enroll.desc" },
  tokens: { title: "nav.gov.enrollTokens", description: "nodes.token.listHint" },
};

/**
 * 主机接入域共用页框：
 * - 主机名录 / 接入向导 / 加入令牌 均为治理侧栏独立入口，各自以自身概念域命名页头，不再混装跨概念域 Tab。
 */
export function FleetScaffold({ section, actions, children }: { section: FleetSection; actions?: ReactNode; children: ReactNode }) {
  const { t } = useI18n();
  const title = t(SECTION_KEYS[section].title);
  return (
    <PageScaffold
      title={title}
      description={t(SECTION_KEYS[section].description)}
      regionLabel={title}
      actions={actions}
    >
      {children}
    </PageScaffold>
  );
}
