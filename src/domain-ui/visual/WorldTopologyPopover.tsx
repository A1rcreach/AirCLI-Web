import { AnimatePresence, m } from "motion/react";
import { clsx } from "clsx";
import { HostPresenceIndicator, type HostPresenceState } from "../../components/base/HostPresenceIndicator";
import { NavigationCue } from "../../components/base/NavigationCue";
import type { RegionCluster } from "../../primitive/geo";
import { isMotionReduced } from "../../primitive/reduced-motion";
import { SPRING_SNAPPY } from "../../runtime/motion";
import { hostHealth } from "./world-topology-model";

export interface WorldTopologyPopoverProps {
  readonly cluster: RegionCluster | null;
  readonly placement?: "anchored" | "corner";
  readonly leftPct?: number;
  readonly topPct?: number;
  readonly locale: "zh" | "en";
  readonly onSelectHost?: (hostId: string) => void;
  readonly onMouseEnter?: () => void;
  readonly onMouseLeave?: () => void;
}

function toPresenceState(health: ReturnType<typeof hostHealth>): HostPresenceState {
  if (health === "online") return "online";
  if (health === "warning") return "degraded";
  return "offline";
}

/** 2D / 3D 共享 L3 光学玻璃主机列表浮窗：外层定位与内层 AnimatePresence GPU 弹簧进退场正交分离 */
export function WorldTopologyPopover({
  cluster: activeCluster,
  placement = "anchored",
  leftPct = 50,
  topPct = 45,
  locale,
  onSelectHost,
  onMouseEnter,
  onMouseLeave,
}: WorldTopologyPopoverProps) {
  const reduced = isMotionReduced();

  return (
    <div
      style={
        placement === "anchored"
          ? { left: `${leftPct}%`, top: `${topPct}%` }
          : undefined
      }
      className={clsx(
        "pointer-events-none absolute z-30",
        placement === "anchored"
          ? "w-56 -translate-x-1/2 -translate-y-[calc(100%+14px)]"
          : "right-3 bottom-3 w-52",
      )}
    >
      <AnimatePresence>
        {activeCluster ? (
          <m.div
            key={activeCluster.region.key}
            data-topology-popover=""
            data-testid="world-map-popover"
            onMouseEnter={onMouseEnter}
            onMouseLeave={onMouseLeave}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.96 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.96 }}
            transition={reduced ? { duration: 0.1 } : SPRING_SNAPPY}
            className="pointer-events-auto rounded-xl border border-(--card-border) bg-(--card-bg) p-2.5 shadow-(--elevation-3) backdrop-blur-(--surface-blur)"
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
          </m.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
