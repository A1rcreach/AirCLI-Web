import { useId } from "react";
import { clsx } from "clsx";
import * as m from "motion/react-m";
import {
  Gauge,
  Layers,
  LayoutGrid,
  List,
  Plus,
  Search,
  Star,
  TriangleAlert,
  Wifi,
  WifiOff,
  X,
  type LucideIcon,
} from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { AppLink } from "../../navigation";
import { SPRING_SNAPPY } from "../../primitive/motion";
import { RegionFlag } from "../../components/visual";
import type { HostFilter } from "./model";
import type { OverviewHostView } from "./prefs";

export interface HostWallCounts {
  readonly all: number;
  readonly attention: number;
  readonly online: number;
  readonly offline: number;
  readonly highLoad: number;
  readonly favorite: number;
}

export interface HostWallToolbarProps {
  readonly filter: HostFilter;
  readonly onFilterChange: (next: HostFilter) => void;
  readonly query: string;
  readonly onQueryChange: (next: string) => void;
  readonly view: OverviewHostView;
  readonly onViewChange: (next: OverviewHostView) => void;
  readonly counts: HostWallCounts;
  readonly selectedRegion?: { readonly code?: string; readonly label: string } | null;
  readonly onClearRegion?: () => void;
}

const FILTERS: readonly { readonly key: HostFilter; readonly icon: LucideIcon }[] = [
  { key: "all", icon: Layers },
  { key: "attention", icon: TriangleAlert },
  { key: "online", icon: Wifi },
  { key: "offline", icon: WifiOff },
  { key: "highLoad", icon: Gauge },
  { key: "favorite", icon: Star },
];

export function HostWallToolbar({
  filter,
  onFilterChange,
  query,
  onQueryChange,
  view,
  onViewChange,
  counts,
  selectedRegion,
  onClearRegion,
}: HostWallToolbarProps) {
  const { t } = useI18n();
  const layoutKey = useId();

  return (
    <div className="flex flex-col gap-2.5 compact:flex-row compact:items-center compact:justify-between">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("overview.wall.filterAria")}>
        {FILTERS.map(({ key, icon: Icon }) => {
          const active = filter === key;
          const count = counts[key];
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => onFilterChange(key)}
              className={clsx(
                "relative inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                active
                  ? "border-transparent text-accent-fg"
                  : "border-line-subtle bg-(--card-bg)/60 text-fg-secondary hover:border-line-default hover:text-fg",
              )}
            >
              {active ? (
                <m.span
                  layoutId={`host-filter-pill-${layoutKey}`}
                  transition={SPRING_SNAPPY}
                  aria-hidden
                  className="pointer-events-none absolute inset-0 rounded-full border border-accent/35 bg-accent-soft"
                />
              ) : null}
              <Icon
                aria-hidden
                strokeWidth={1.75}
                className={clsx(
                  "relative z-1 size-3.5 shrink-0",
                  key === "attention" && count > 0
                    ? "text-state-warning"
                    : active
                      ? "text-accent-fg"
                      : "text-fg-tertiary",
                )}
              />
              <span className="relative z-1">{t(`overview.wall.filter.${key}`)}</span>
              <span
                className={clsx(
                  "relative z-1 font-mono text-2xs tabular-nums",
                  active ? "text-accent-fg/80" : "text-fg-tertiary",
                )}
              >
                {count}
              </span>
            </button>
          );
        })}

        {selectedRegion && onClearRegion ? (
          <button
            type="button"
            onClick={onClearRegion}
            aria-label={t("overview.wall.clearRegion")}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft px-3 text-xs font-medium text-accent-fg transition-colors duration-fast hover:bg-accent/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <RegionFlag code={selectedRegion.code} />
            <span>{t("overview.wall.regionFilter", { name: selectedRegion.label })}</span>
            <X aria-hidden strokeWidth={1.75} className="size-3 shrink-0" />
          </button>
        ) : null}
      </div>

      <div className="flex items-center gap-2">
        <div className="relative flex-1 compact:w-52 compact:flex-none">
          <Search
            aria-hidden
            strokeWidth={1.75}
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-tertiary"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={t("overview.wall.searchPlaceholder")}
            aria-label={t("overview.wall.searchPlaceholder")}
            className="h-8 w-full rounded-full border border-line-subtle bg-(--card-bg)/75 pl-8 pr-3 text-xs text-fg placeholder:text-fg-tertiary outline-none backdrop-blur-(--surface-blur) transition-colors focus:border-accent"
          />
        </div>

        <div
          role="group"
          aria-label={t("overview.wall.viewSwitchAria")}
          className="inline-flex shrink-0 items-center rounded-full border border-line-subtle bg-inset/80 p-0.5"
        >
          {(["grid", "list"] as const).map((mode) => {
            const active = view === mode;
            return (
              <button
                key={mode}
                type="button"
                aria-label={t(mode === "grid" ? "overview.wall.viewGrid" : "overview.wall.viewList")}
                aria-pressed={active}
                onClick={() => onViewChange(mode)}
                className={clsx(
                  "relative inline-flex size-7 items-center justify-center rounded-full transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  active ? "text-fg" : "text-fg-tertiary hover:text-fg",
                )}
              >
                {active ? (
                  <m.span
                    layoutId={`host-view-pill-${layoutKey}`}
                    transition={SPRING_SNAPPY}
                    aria-hidden
                    className="pointer-events-none absolute inset-0 rounded-full bg-(--card-bg) shadow-(--elevation-1)"
                  />
                ) : null}
                {mode === "grid" ? (
                  <LayoutGrid aria-hidden strokeWidth={1.75} className="relative z-1 size-3.5" />
                ) : (
                  <List aria-hidden strokeWidth={1.75} className="relative z-1 size-3.5" />
                )}
              </button>
            );
          })}
        </div>

        <AppLink
          to="/governance/enroll"
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-line-subtle bg-(--card-bg)/75 px-3 text-xs font-medium text-fg transition-colors duration-fast hover:border-line-strong hover:text-accent-fg"
        >
          <Plus aria-hidden strokeWidth={1.75} className="size-3.5 shrink-0 text-fg-tertiary" />
          <span className="hidden narrow:inline">{t("overview.wall.enrollCta")}</span>
        </AppLink>
      </div>
    </div>
  );
}
