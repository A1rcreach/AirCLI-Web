import { useMemo, useState, type ReactNode } from "react";
import { clsx } from "clsx";
import { PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { BREAKPOINTS } from "../../primitive/viewport";
import { useViewportWidth } from "../../runtime/viewport";
import { ScrollRegion } from "../../layout/ScrollRegion";
import { Tooltip } from "../../components/base/Tooltip";
import { ListDetailContext } from "../../components/composite/list-detail";
import { SplitResizeHandle } from "../../components/base/SplitResizeHandle";
import { useSplitSize } from "../../runtime/split-size";
import { STORAGE_KEYS, createStorageStore, flagCodec } from "../../primitive/storage";
import { useHostQuery, queryKeys } from "../../api";
import { useSources } from "../../ports";
import { AppLink, useCurrentHostId, useCurrentRoute } from "../../navigation";
import { PhaseOrb, RuntimeChip } from "./labels";
import { LIST_POLL_MS, refName, type ServiceSearch } from "./model";

const MASTER_DEFAULT_PX = 296;
const MASTER_MIN_PX = 220;
const MASTER_MAX_PX = 460;
const collapsedStore = createStorageStore<boolean>({
  key: STORAGE_KEYS.servicesMasterCollapsed,
  fallback: false,
  codec: flagCodec,
});

function extractServiceName(pathname: string): string | null {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] !== "hosts" || parts[2] !== "services" || !parts[3]) return null;
  if (parts[3] === "new" || parts[3] === "adopt" || parts[3] === "discovery") return null;
  try {
    return decodeURIComponent(parts[3]);
  } catch {
    return parts[3];
  }
}

/**
 * 服务主从分栏工作台：
 * - 在 /services/$name 详情路由且视口宽于 inspector 断点（≥1180px）时，左侧提供可缩放服务目录，右侧联动详情；
 * - 拖拽分隔手柄平滑调宽，双击/回车恢复默认宽度，键盘左右方向键微调，localStorage 持久化；
 * - 窄屏或列表页/向导页自动回退为单栏，零异常。
 */
export function ServicesWorkbench({ search, children }: { search: ServiceSearch; children: ReactNode }) {
  const { t } = useI18n();
  const { pathname } = useCurrentRoute();
  const hostId = useCurrentHostId();
  const width = useViewportWidth();
  const activeName = extractServiceName(pathname);
  const wide = width >= BREAKPOINTS.inspector;
  const splitActive = Boolean(activeName) && wide;

  const [collapsed, setCollapsedState] = useState<boolean>(() => collapsedStore.get());
  const [filter, setFilter] = useState("");
  const [, setSelected] = useState<string | null>(activeName);
  const split = useSplitSize("services-master", {
    defaultPx: MASTER_DEFAULT_PX,
    min: MASTER_MIN_PX,
    max: MASTER_MAX_PX,
  });

  const { services: source } = useSources();
  const services = useHostQuery((n) => queryKeys.host.services.list(n), (signal) => source.list(signal), {
    enabled: splitActive,
    refetchInterval: splitActive ? LIST_POLL_MS : false,
  });

  const list = useMemo(() => services.data ?? [], [services.data]);
  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return list;
    return list.filter((s) =>
      [s.name, s.runtime, s.phase, s.docker?.image ?? "", refName(s.ref)].some((v) => v.toLowerCase().includes(q)),
    );
  }, [list, filter]);

  const ctx = useMemo(() => ({ reload: services.reload, setSelected }), [services.reload]);

  const setCollapsed = (next: boolean) => {
    setCollapsedState(next);
    collapsedStore.set(next);
  };

  if (!splitActive) {
    return <>{children}</>;
  }

  return (
    <ListDetailContext.Provider value={ctx}>
      <div className="flex min-h-0 flex-1 overflow-hidden" data-services-workbench="">
        {collapsed ? (
          <div className="flex shrink-0 flex-col items-center border-r border-line-subtle bg-surface/40 px-1.5 py-2.5">
            <Tooltip side="right" content={t("services.workbench.showList")}>
              <button
                type="button"
                aria-label={t("services.workbench.showList")}
                data-sound="toggle"
                onClick={() => setCollapsed(false)}
                className="inline-flex size-8 items-center justify-center rounded-md text-fg-tertiary transition-colors duration-fast hover:bg-hover hover:text-fg"
              >
                <PanelLeftOpen aria-hidden className="size-4" />
              </button>
            </Tooltip>
          </div>
        ) : (
          <>
            <aside
              aria-label={t("services.workbench.list")}
              data-services-master=""
              style={{ width: split.size }}
              className="flex min-h-0 shrink-0 flex-col bg-surface/35"
            >
              <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-line-subtle px-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-xs font-semibold tracking-tight text-fg">{t("services.workbench.list")}</span>
                  <span className="rounded-full bg-surface px-1.5 py-0.5 font-mono text-2xs text-fg-tertiary">{list.length}</span>
                </div>
                <Tooltip side="bottom" content={t("services.workbench.hideList")}>
                  <button
                    type="button"
                    aria-label={t("services.workbench.hideList")}
                    data-sound="toggle"
                    onClick={() => setCollapsed(true)}
                    className="inline-flex size-7 items-center justify-center rounded-sm text-fg-tertiary transition-colors duration-fast hover:bg-hover hover:text-fg"
                  >
                    <PanelLeftClose aria-hidden className="size-3.5" />
                  </button>
                </Tooltip>
              </div>

              <div className="shrink-0 border-b border-line-subtle/70 px-2.5 py-2">
                <div className="flex h-8 items-center gap-2 rounded-md border border-line-subtle bg-surface/80 px-2.5 focus-within:border-accent">
                  <Search aria-hidden className="size-3.5 shrink-0 text-fg-tertiary" />
                  <input
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    placeholder={t("services.workbench.filter")}
                    aria-label={t("services.workbench.filter")}
                    className="h-full min-w-0 flex-1 bg-transparent text-xs text-fg outline-none placeholder:text-fg-tertiary"
                  />
                </div>
              </div>

              <ScrollRegion label={t("services.workbench.list")} className="p-2">
                <ul className="flex flex-col gap-1">
                  {filtered.map((s) => {
                    const isCurrent = s.name === activeName;
                    return (
                      <li key={s.name}>
                        <AppLink
                          to="/hosts/$hostId/services/$name"
                          params={{ hostId, name: s.name }}
                          search={{ ...search }}
                          data-sound="switch"
                          aria-current={isCurrent ? "page" : undefined}
                          className={clsx(
                            "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs transition-colors duration-fast",
                            isCurrent
                              ? "bg-selected font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-line)]"
                              : "text-fg-secondary hover:bg-hover hover:text-fg",
                          )}
                        >
                          <PhaseOrb phase={s.phase} size="sm" />
                          <span className="min-w-0 flex-1 truncate font-mono">{s.name}</span>
                          <RuntimeChip runtime={s.runtime} />
                        </AppLink>
                      </li>
                    );
                  })}
                </ul>
              </ScrollRegion>
            </aside>

            <SplitResizeHandle
              value={split.size}
              min={MASTER_MIN_PX}
              max={MASTER_MAX_PX}
              direction="right"
              label={t("split.resizeServices")}
              onChange={split.setSize}
              onReset={split.reset}
              onDraggingChange={split.setIsDragging}
            />
          </>
        )}

        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{children}</div>
      </div>
    </ListDetailContext.Provider>
  );
}
