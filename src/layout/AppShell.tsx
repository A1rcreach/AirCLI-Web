import { useMemo, useState, type ReactNode } from "react";
import { useShortcut } from "../primitive/keyboard";
import { Dialog as D } from "radix-ui";
import { clsx } from "clsx";
import { ShellContext, type InspectorMeta } from "./shell-context";
import { BREAKPOINTS, useViewportWidth } from "./viewport";
import { StageView } from "../motion";
import { useNodeScope } from "../node-scope";

interface AppShellProps {
  sidebar: ReactNode;
  topbar: ReactNode;
  statusBar: ReactNode;
  inspector?: ReactNode;
  /** 窄屏时的抽屉式导航与命令面板等浮层，挂在外框之外 */
  overlays?: ReactNode;
  skipLabel: string;
  /** 当前视图的标识（模块 id）：变化时主区内容做一次视图切换入场 */
  viewKey?: string;
  children: ReactNode;
}

/**
 * 应用外框：100dvh 的 CSS Grid，整页不滚动。
 *   ┌────────┬──────────────────────────────┐
 *   │        │ topbar                       │
 *   │sidebar ├───────────────────┬──────────┤
 *   │        │ main（独立滚动）   │inspector │
 *   ├────────┴───────────────────┴──────────┤
 *   │ status bar                            │
 *   └───────────────────────────────────────┘
 */
export function AppShell({ sidebar, topbar, statusBar, inspector, overlays, skipLabel, viewKey, children }: AppShellProps) {
  const width = useViewportWidth();
  const { isRemote } = useNodeScope();
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [sidebarPreference, setSidebarCollapsed] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [inspectorHost, setInspectorHost] = useState<HTMLElement | null>(null);
  const [inspectorMeta, setInspectorMeta] = useState<InspectorMeta | null>(null);
  const narrow = width < BREAKPOINTS.narrow;
  const sidebarCollapsed = sidebarPreference || (width < BREAKPOINTS.compact && !narrow);
  const inspectorDocked = width >= BREAKPOINTS.inspector;

  // 外框快捷键登记到唯一的分发器（src/primitive/keyboard）
  useShortcut("shell.command", "mod+k", () => setCommandOpen((open) => !open));
  useShortcut("shell.sidebar", "mod+\\", () => setSidebarCollapsed((c) => !c));
  useShortcut("shell.inspector", "mod+.", () => setInspectorOpen((o) => !o));

  const state = useMemo(
    () => ({ inspectorOpen, setInspectorOpen, sidebarCollapsed, setSidebarCollapsed, commandOpen, setCommandOpen, navOpen, setNavOpen, narrow, inspectorHost, setInspectorHost, inspectorMeta, setInspectorMeta }),
    [inspectorOpen, sidebarCollapsed, commandOpen, navOpen, narrow, inspectorHost, inspectorMeta],
  );

  const showInspector = Boolean(inspector) && inspectorOpen;
  const sidebarWidth = narrow ? "0px" : sidebarCollapsed ? "var(--layout-sidebar-width-collapsed)" : "var(--layout-sidebar-width)";

  return (
    <ShellContext.Provider value={state}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-(--z-tooltip) focus:rounded-sm focus:bg-accent focus:px-3 focus:py-1.5 focus:text-fg-on-accent">
        {skipLabel}
      </a>
      <div
        data-app-shell=""
        data-sidebar={narrow ? "drawer" : sidebarCollapsed ? "collapsed" : "expanded"}
        data-inspector={showInspector ? (inspectorDocked ? "docked" : "overlay") : "closed"}
        className="glow-ambient grid h-dvh w-full overflow-hidden bg-page transition-[grid-template-columns] duration-slow ease-out"
        style={{
          gridTemplateColumns: `${sidebarWidth} minmax(0, 1fr) ${showInspector && inspectorDocked ? "var(--layout-inspector-width)" : "0px"}`,
          gridTemplateRows: "var(--layout-header-height) minmax(0, 1fr) var(--layout-statusbar-height)",
          gridTemplateAreas: '"sidebar topbar topbar" "sidebar main inspector" "status status status"',
        }}
      >
        <div className={clsx("min-h-0 overflow-hidden [grid-area:sidebar]", narrow && "invisible")}>{narrow ? null : sidebar}</div>
        <div className="min-w-0 [grid-area:topbar]">{topbar}</div>
        {/* 舞台：主区是画布上一块独立的圆角面板（窄屏铺满），与侧栏、顶栏、状态栏分出层次 */}
        <main
          id="main"
          tabIndex={-1}
          className={clsx(
            "relative flex min-h-0 min-w-0 flex-col overflow-hidden bg-(--stage-bg) outline-none backdrop-blur-(--surface-blur) [--scroll-fade:var(--stage-bg)] [grid-area:main] narrow:mb-1 narrow:mr-2 narrow:rounded-(--stage-radius) narrow:border narrow:shadow-(--stage-shadow)",
            isRemote ? "narrow:border-accent/35" : "narrow:border-(--stage-border)",
          )}
        >
          {isRemote ? (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px bg-gradient-to-r from-transparent via-accent/70 to-transparent"
            />
          ) : null}
          <StageView viewKey={viewKey} className="flex min-h-0 min-w-0 flex-1 flex-col">
            {children}
          </StageView>
        </main>
        {showInspector && narrow ? <div aria-hidden className="fixed inset-0 z-(--z-drawer) bg-scrim animate-overlay-in" onClick={() => (inspectorMeta ? inspectorMeta.onClose() : setInspectorOpen(false))} /> : null}
        <aside
          aria-hidden={!showInspector}
          className={clsx(
            "min-h-0 overflow-hidden [grid-area:inspector]",
            showInspector && inspectorDocked && "mb-1 mr-2 rounded-(--stage-radius) border border-(--stage-border) bg-(--stage-bg) shadow-(--stage-shadow)",
            showInspector && !inspectorDocked && !narrow && "fixed rounded-l-(--stage-radius) border-l border-(--stage-border) bottom-(--layout-statusbar-height) right-0 top-(--layout-header-height) z-(--z-drawer) w-[min(var(--layout-inspector-width),100vw)] shadow-overlay",
            // 手机：详情是从底部升起的整幅抽屉（顶部留出一指宽看到底下的页面），带抓手，单手可达
            showInspector && narrow && "fixed inset-x-0 bottom-0 top-[max(2.75rem,calc(env(safe-area-inset-top)+1.5rem))] z-(--z-drawer) flex flex-col rounded-t-2xl border-t border-(--stage-border) bg-(--panel-bg) pb-[env(safe-area-inset-bottom)] shadow-overlay animate-sheet-up",
          )}
        >
          {showInspector && narrow ? <div aria-hidden className="mx-auto mb-0.5 mt-2 h-1 w-9 shrink-0 rounded-full bg-line" /> : null}
          {showInspector ? inspector : null}
        </aside>
        <div className="min-w-0 [grid-area:status]">{statusBar}</div>
      </div>
      {overlays}
      {narrow ? (
        <D.Root open={navOpen} onOpenChange={setNavOpen}>
          <D.Portal>
            <D.Overlay className="fixed inset-0 z-(--z-drawer) bg-scrim animate-overlay-in" />
            <D.Content aria-label={skipLabel} className="fixed inset-y-0 left-0 z-(--z-drawer) w-[min(var(--layout-sidebar-width),min(85vw,320px))] bg-(--sidebar-bg) shadow-overlay outline-none animate-sheet-up [animation-name:nav-drawer-in] pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]" onClick={() => setNavOpen(false)}>
              <D.Title className="sr-only">Navigation</D.Title>
              {sidebar}
            </D.Content>
          </D.Portal>
        </D.Root>
      ) : null}
    </ShellContext.Provider>
  );
}

