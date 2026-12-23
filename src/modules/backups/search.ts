export const BACKUPS_TABS = ["overview", "policies", "targets", "snapshots"] as const;
export type BackupsTab = (typeof BACKUPS_TABS)[number];

export interface BackupsSearch {
  readonly tab: BackupsTab;
}

const VALID_TABS: ReadonlySet<string> = new Set(BACKUPS_TABS);

export function parseBackupsSearch(raw: Record<string, unknown>): BackupsSearch {
  const tab = typeof raw.tab === "string" && VALID_TABS.has(raw.tab) ? (raw.tab as BackupsTab) : "overview";
  return { tab };
}
