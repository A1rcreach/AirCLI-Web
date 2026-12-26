import { HostPresenceIndicator, type HostPresenceState } from "../../components/base/HostPresenceIndicator";
import { NavigationCue } from "../../components/base/NavigationCue";
import type { RegionCluster } from "../../primitive/geo";
import { hostHealth } from "./world-topology-model";

export interface WorldTopologyPopoverProps {
  readonly cluster: RegionCluster;
  readonly leftPct: number;
  readonly topPct: number;
  readonly locale: "zh" | "en";
  readonly onSelectHost?: (hostId: string) => void;
}

function toPresenceState(health: ReturnType<typeof hostHealth>): HostPresenceState {
  if (health === "online") return "online";
  if (health === "warning") return "degraded";
  return "offline";
}

/** 悬停 / 选中地区时浮现的 L3 光学玻璃主机列表气泡 */
export function WorldTopologyPopover({
  cluster: activeCluster,
  leftPct: popoverLeftPct,
  topPct: popoverTopPct,
  locale,
  onSelectHost,
}: WorldTopologyPopoverProps) {
  return (
    <div
      data-testid="world-map-popover"
      style={{
        left: `${popoverLeftPct}%`,
        top: `${popoverTopPct}%`,
      }}
      className="pointer-events-auto absolute z-30 w-56 -translate-x-1/2 -translate-y-[calc(100%+14px)] rounded-xl border border-(--card-border) bg-(--card-bg) p-2.5 shadow-(--elevation-3) backdrop-blur-(--surface-blur)"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line-subtle pb-1.5">
        <span className="truncate text-xs font-semibold text-fg">
          {locale === "en" ? activeCluster.region.nameEn : activeCluster.region.nameZh}
        </span>
        <span className="font-mono text-2xs tabular-nums text-fg-tertiary">
          {activeCluster.onlineCount}/{activeCluster.hosts.length}
        </span>
      </div>
      <ul className="mt-1.5 flex max-h-28 flex-col gap-0.5 overflow-y-auto">
        {activeCluster.hosts.map((h) => (
          <li key={h.id}>
            <button
              type="button"
              onClick={() => onSelectHost?.(h.id)}
              className="group/row flex w-full items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left text-2xs transition-colors hover:bg-surface-hover"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <HostPresenceIndicator state={toPresenceState(hostHealth(h))} size="sm" />
                <span className="truncate font-medium text-fg">{h.name}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1">
                {h.online && typeof h.cpuPercent === "number" ? (
                  <span className="font-mono text-[10px] tabular-nums text-fg-tertiary">
                    {Math.round(h.cpuPercent)}%
                  </span>
                ) : null}
                <NavigationCue
                  kind="drill"
                  className="size-3 text-fg-tertiary opacity-70 group-hover/row:translate-x-0.5 group-hover/row:opacity-100"
                />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
