import { clsx } from "clsx";
import * as m from "motion/react-m";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { SPRING_SNAPPY } from "../../primitive/motion";
import { BACKUPS_TABS, type BackupsTab } from "./search";
import { OverviewTab } from "./OverviewTab";
import { PoliciesTab } from "./PoliciesTab";
import { TargetsTab } from "./TargetsTab";
import { SnapshotsTab } from "./SnapshotsTab";

const TAB_LABEL_KEY = {
  overview: "backups.tab.overview",
  policies: "backups.tab.policies",
  targets: "backups.tab.targets",
  snapshots: "backups.tab.snapshots",
} as const satisfies Record<BackupsTab, Parameters<ReturnType<typeof useI18n>["t"]>[0]>;

export interface BackupsPageProps {
  readonly tab: BackupsTab;
  readonly onTabChange: (tab: BackupsTab) => void;
}

/** /governance/backups：声明式定时备份与异地加密快照治理页（4 标签页）。 */
export function BackupsPage({ tab, onTabChange }: BackupsPageProps) {
  const { t } = useI18n();
  const title = t("module.backups");

  return (
    <PageScaffold title={title} description={t("module.backups.desc")} regionLabel={title}>
      <div className="flex flex-col gap-4">
        <div
          role="tablist"
          aria-label={t("backups.tabs.aria")}
          className="inline-flex flex-wrap items-center gap-1 self-start rounded-lg border border-line-subtle bg-page/70 p-1"
        >
          {BACKUPS_TABS.map((id) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(id)}
                className={clsx(
                  "relative rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-fast",
                  active ? "text-fg" : "text-fg-tertiary hover:text-fg",
                )}
              >
                {active ? (
                  <m.span
                    layoutId="backups-tab-pill"
                    transition={SPRING_SNAPPY}
                    aria-hidden
                    className="absolute inset-0 rounded-md bg-raised shadow-raised"
                  />
                ) : null}
                <span className="relative z-10">{t(TAB_LABEL_KEY[id])}</span>
              </button>
            );
          })}
        </div>

        <div role="tabpanel">
          {tab === "overview" ? <OverviewTab onSwitchTab={onTabChange} /> : null}
          {tab === "policies" ? <PoliciesTab /> : null}
          {tab === "targets" ? <TargetsTab /> : null}
          {tab === "snapshots" ? <SnapshotsTab /> : null}
        </div>
      </div>
    </PageScaffold>
  );
}
