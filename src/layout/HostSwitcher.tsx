import { useMemo, useState } from "react";
import { Popover } from "radix-ui";
import { ArrowLeft, Check, ChevronDown, ChevronLeft, ChevronRight, Cpu, Search, Server, Star } from "lucide-react";
import { clsx } from "clsx";
import { useQuery } from "@tanstack/react-query";
import { useAppClient, queryKeys } from "../api";
import { useAccessState } from "../access";
import { useI18n } from "../i18n/i18n-context";
import { AppLink, switchHostPath, useCurrentRoute, useNavigation } from "../navigation";
import { LOCAL_HOST_ID } from "../primitive/local-host";
import { toggleFavoriteHost, useFavoriteHosts } from "../node-scope/host-favorites";
import { SharedPiece } from "../primitive/shared-element";
import { sharedId } from "../primitive/shared-id";
import { setStageDirection } from "../primitive/stage-direction";
import { Tooltip } from "../components/base/Tooltip";
import type { NodeInfo } from "../contract/contract";
import { resolveHostDirectory, type HostDirectoryRecord } from "../node-scope/host-directory";

interface HostOption {
  id: string;
  name: string;
  online: boolean;
  status: string;
  address?: string;
  region?: string;
  os?: string;
  group: string;
  isLocal?: boolean;
}

function regionToFlag(code?: string): string | null {
  if (!code) return null;
  const cc = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return null;
  const base = 0x1f1e6;
  return String.fromCodePoint(base + cc.charCodeAt(0) - 65, base + cc.charCodeAt(1) - 65);
}

function HostIdentityGlyph({ region, isLocal }: { region?: string; isLocal?: boolean }) {
  const flag = regionToFlag(region);
  if (flag) {
    return (
      <span aria-hidden className="text-sm leading-none">
        {flag}
      </span>
    );
  }
  if (isLocal) {
    return <Cpu aria-hidden className="size-3.5 shrink-0 text-accent-fg" />;
  }
  return <Server aria-hidden className="size-3.5 shrink-0 text-fg-tertiary" />;
}

export interface HostSwitcherProps {
  /** 当前单机工作区 URL 中的 hostId */
  hostId: string;
}

/**
 * 单机工作区顶栏主机上下文锚点：
 *   ← 全部主机  /  ‹ [地区/OS 标识] 主机名 [在线脉冲] ▾ ›
 * 支持一步上下切机（保留当前单机子页）与带即时搜索、分组、收藏置顶的弹出选择器。
 */
export function HostSwitcher({ hostId }: HostSwitcherProps) {
  const { t } = useI18n();
  const client = useAppClient();
  const { snapshot } = useAccessState();
  const { pathname } = useCurrentRoute();
  const { navigatePath } = useNavigation();
  const favorites = useFavoriteHosts();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const canListHosts = Boolean(snapshot?.ops.get("node.list")?.allow);
  const { data: nodes = [] } = useQuery<NodeInfo[]>({
    queryKey: queryKeys.hub.fleet.directory,
    queryFn: async () => (await client.call("node.list")).nodes ?? [],
    enabled: canListHosts,
    staleTime: 30_000,
  });

  const defaultGroup = t("shell.host.groupDefault");

  const options = useMemo<HostOption[]>(() => {
    // 统一托管主机目录：全模式直接消费后端 node.list 唯一真相源
    const directory = resolveHostDirectory<HostDirectoryRecord & { readonly info?: NodeInfo }>({
      hubMode: undefined,
      hubNodeId: undefined,
      nodes: nodes.map((n) => ({
        id: n.id,
        name: n.name,
        labels: n.labels ?? {},
        status: n.status,
        inventoryStale: n.inventory_stale,
        appliedGeneration: n.applied_generation,
        pendingGeneration: n.pending_generation,
        hostCapabilities: n.host_capabilities ?? [],
        hostCapabilitiesAsOf: n.host_capabilities_as_of ?? 0,
        hostCapabilitiesStale: Boolean(n.host_capabilities_stale),
        info: n,
      })),
      localHostId: LOCAL_HOST_ID,
    });
    const mapped: HostOption[] = directory.entries.map((entry) => {
      const labels = entry.record.labels;
      return {
        id: entry.id,
        name: entry.name,
        online: entry.record.status === "online",
        status: entry.record.status,
        address: labels.ip || labels.address || labels.host,
        region: labels.country || labels.region,
        os: labels.os,
        group: labels.group || labels.env || labels.region || defaultGroup,
        ...(entry.local ? { isLocal: true } : {}),
      };
    });

    // 若目录尚未加载完成，或处于集群模式下访问 /hosts/local 路由别名，保证当前路由有可读条目
    if (hostId === LOCAL_HOST_ID && !mapped.some((m) => m.id === LOCAL_HOST_ID)) {
      const localHub = mapped.find((m) => m.isLocal);
      if (!localHub) {
        mapped.unshift({
          id: LOCAL_HOST_ID,
          name: t("shell.host.localHost"),
          online: true,
          status: "online",
          group: defaultGroup,
          isLocal: true,
        });
      }
    } else if (!mapped.some((m) => m.id === hostId)) {
      mapped.unshift({
        id: hostId,
        name: hostId,
        online: true,
        status: "online",
        group: defaultGroup,
      });
    }
    return mapped;
  }, [defaultGroup, hostId, nodes, t]);

  const favSet = useMemo(() => new Set(favorites), [favorites]);

  const ordered = useMemo(() => {
    const favs = options.filter((o) => favSet.has(o.id));
    const rest = options.filter((o) => !favSet.has(o.id));
    return [...favs, ...rest];
  }, [favSet, options]);

  const exactIdx = ordered.findIndex((o) => o.id === hostId);
  const aliasIdx = hostId === LOCAL_HOST_ID ? ordered.findIndex((o) => o.isLocal) : -1;
  const currentIndex = Math.max(0, exactIdx >= 0 ? exactIdx : aliasIdx);
  const current = ordered[currentIndex] ?? {
    id: hostId,
    name: hostId === LOCAL_HOST_ID ? t("shell.host.localHost") : hostId,
    online: true,
    status: "online",
    group: defaultGroup,
    isLocal: hostId === LOCAL_HOST_ID,
  };

  const canStep = ordered.length > 1;
  const selectHost = (nextId: string) => {
    setOpen(false);
    setQuery("");
    if (nextId === hostId) return;
    void navigatePath(switchHostPath(pathname, nextId));
  };

  const stepHost = (delta: -1 | 1) => {
    if (!canStep) return;
    const nextIdx = (currentIndex + delta + ordered.length) % ordered.length;
    const target = ordered[nextIdx];
    if (target) {
      setStageDirection(delta);
      selectHost(target.id);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ordered;
    return ordered.filter((o) =>
      [o.name, o.id, o.address ?? "", o.group, o.region ?? "", o.os ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [ordered, query]);

  const favoriteMatches = useMemo(() => filtered.filter((o) => favSet.has(o.id)), [favSet, filtered]);
  const groupedMatches = useMemo(() => {
    const map = new Map<string, HostOption[]>();
    for (const item of filtered) {
      if (favSet.has(item.id)) continue;
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return [...map.entries()];
  }, [favSet, filtered]);

  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <AppLink
        to="/overview"
        search={{ view: "all" }}
        exact
        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-fg-secondary transition-colors duration-fast hover:bg-hover hover:text-fg"
      >
        <ArrowLeft aria-hidden className="size-3.5" />
        <span className="hidden narrow:inline">{t("shell.host.allHosts")}</span>
      </AppLink>

      <span aria-hidden className="text-fg-disabled">/</span>

      <div className="inline-flex min-w-0 items-center rounded-full border border-line-subtle bg-(--stage-bg)/85 p-0.5 shadow-xs">
        <Tooltip content={t("shell.host.prev")} side="bottom">
          <button
            type="button"
            aria-label={t("shell.host.prev")}
            disabled={!canStep}
            onClick={() => stepHost(-1)}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-fg-secondary transition-colors duration-fast hover:bg-hover hover:text-fg disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronLeft aria-hidden className="size-3.5" />
          </button>
        </Tooltip>

        <Popover.Root open={open} onOpenChange={(next) => { setOpen(next); if (!next) setQuery(""); }}>
          <Popover.Trigger
            aria-label={t("shell.host.switch")}
            className="inline-flex h-7 min-w-0 max-w-52 items-center gap-1.5 rounded-full px-2 text-xs font-medium text-fg transition-colors duration-fast outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-accent"
          >
            <HostIdentityGlyph region={current.region} isLocal={current.isLocal} />
            <SharedPiece id={sharedId("host", current.id, "title")} className="min-w-0">
              <span className="truncate">{current.name}</span>
            </SharedPiece>
            <SharedPiece id={sharedId("host", current.id, "status")} className="shrink-0">
              <span
                aria-label={current.online ? t("shell.host.online") : t("shell.host.offline")}
                className={clsx(
                  "size-2 shrink-0 rounded-full",
                  current.online
                    ? "bg-state-success animate-node-pulse shadow-[0_0_0_2px_var(--color-success-tint)]"
                    : "bg-fg-disabled",
                )}
              />
            </SharedPiece>
            <ChevronDown aria-hidden className="size-3 shrink-0 text-fg-tertiary" />
          </Popover.Trigger>

          <Popover.Portal>
            <Popover.Content
              align="start"
              sideOffset={8}
              className="z-(--z-popover) w-80 origin-(--radix-popover-content-transform-origin) rounded-xl border border-(--overlay-border) bg-(--overlay-bg) p-2 shadow-(--overlay-shadow) backdrop-blur-(--surface-blur) animate-pop-in"
            >
              <div className="relative mb-2">
                <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-tertiary" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t("shell.host.searchPlaceholder")}
                  aria-label={t("shell.host.searchPlaceholder")}
                  autoFocus
                  className="h-8 w-full rounded-lg border border-line-subtle bg-inset pl-8 pr-2.5 text-xs text-fg placeholder:text-fg-tertiary outline-none focus:border-accent"
                />
              </div>

              <div className="max-h-72 overflow-y-auto pr-0.5">
                {filtered.length === 0 ? (
                  <p className="px-2 py-6 text-center text-xs text-fg-tertiary">{t("shell.host.emptySearch")}</p>
                ) : (
                  <>
                    {favoriteMatches.length > 0 ? (
                      <HostGroupSection
                        title={t("shell.host.favorites")}
                        hosts={favoriteMatches}
                        currentId={hostId}
                        favSet={favSet}
                        onSelect={selectHost}
                        onToggleFav={toggleFavoriteHost}
                      />
                    ) : null}
                    {groupedMatches.map(([groupName, items]) => (
                      <HostGroupSection
                        key={groupName}
                        title={groupName}
                        hosts={items}
                        currentId={hostId}
                        favSet={favSet}
                        onSelect={selectHost}
                        onToggleFav={toggleFavoriteHost}
                      />
                    ))}
                  </>
                )}
              </div>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>

        <Tooltip content={t("shell.host.next")} side="bottom">
          <button
            type="button"
            aria-label={t("shell.host.next")}
            disabled={!canStep}
            onClick={() => stepHost(1)}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-fg-secondary transition-colors duration-fast hover:bg-hover hover:text-fg disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronRight aria-hidden className="size-3.5" />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}

function HostGroupSection({
  title,
  hosts,
  currentId,
  favSet,
  onSelect,
  onToggleFav,
}: {
  title: string;
  hosts: readonly HostOption[];
  currentId: string;
  favSet: ReadonlySet<string>;
  onSelect: (id: string) => void;
  onToggleFav: (id: string) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="mb-1.5 last:mb-0">
      <div className="px-2 py-1 text-2xs font-medium uppercase tracking-wider text-fg-tertiary">{title}</div>
      <ul className="flex flex-col gap-0.5">
        {hosts.map((host) => {
          const selected = host.id === currentId;
          const isFav = favSet.has(host.id);
          return (
            <li key={host.id} className="group flex items-center gap-1 rounded-lg hover:bg-hover">
              <button
                type="button"
                onClick={() => onSelect(host.id)}
                className={clsx(
                  "flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  selected ? "font-medium text-fg" : "text-fg-secondary group-hover:text-fg",
                )}
              >
                <span
                  aria-hidden
                  className={clsx(
                    "size-2 shrink-0 rounded-full",
                    host.online ? "bg-state-success shadow-[0_0_0_2px_var(--color-success-tint)]" : "bg-fg-disabled",
                  )}
                />
                <HostIdentityGlyph region={host.region} isLocal={host.isLocal} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate">{host.name}</span>
                  {host.address || host.id !== host.name ? (
                    <span className="truncate font-mono text-2xs text-fg-tertiary">{host.address || host.id}</span>
                  ) : null}
                </span>
                {selected ? <Check aria-hidden className="size-3.5 shrink-0 text-accent-fg" /> : null}
              </button>
              <button
                type="button"
                aria-label={t(isFav ? "shell.host.unfavorite" : "shell.host.favorite")}
                aria-pressed={isFav}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFav(host.id);
                }}
                className={clsx(
                  "mr-1 inline-flex size-6 shrink-0 items-center justify-center rounded-md transition-opacity duration-fast hover:bg-surface",
                  isFav ? "text-state-warning opacity-100" : "text-fg-tertiary opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
                )}
              >
                <Star aria-hidden className={clsx("size-3.5", isFav && "fill-current")} />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
