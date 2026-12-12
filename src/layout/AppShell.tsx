import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Dialog as D } from "radix-ui";
import { clsx } from "clsx";
import { ShellContext } from "./shell-context";
import { BREAKPOINTS, useViewportWidth } from "./viewport";

interface AppShellProps {
  sidebar: ReactNode;
  topbar: ReactNode;
  statusBar: ReactNode;
  inspector?: ReactNode;
  /** 窄屏时的抽屉式导航与命令面板等浮层，挂在外框之外 */
  overlays?: ReactNode;
  skipLabel: string;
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
export function AppShell({ sidebar, topbar, statusBar, inspector, overlays, skipLabel, children }: AppShellProps) {
  const width = useViewportWidth();
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [sidebarPreference, setSidebarCollapsed] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const narrow = width < BREAKPOINTS.narrow;
  const sidebarCollapsed = sidebarPreference || (width < BREAKPOINTS.compact && !narrow);
  const inspectorDocked = width >= BREAKPOINTS.inspector;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((open) => !open);
      }
      if ((event.metaKey || event.ctrlKey) && event.key === "\\") {
        event.preventDefault();
        setSidebarCollapsed((c) => !c);
      }
      if ((event.metaKey || event.ctrlKey) && event.key === ".") {
        event.preventDefault();
        setInspectorOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const state = useMemo(
    () => ({ inspectorOpen, setInspectorOpen, sidebarCollapsed, setSidebarCollapsed, commandOpen, setCommandOpen, navOpen, setNavOpen, narrow }),
    [inspectorOpen, sidebarCollapsed, commandOpen, navOpen, narrow],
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
        <main id="main" tabIndex={-1} className="flex min-h-0 min-w-0 flex-col outline-none [grid-area:main]">
          {children}
        </main>
        <aside
          aria-hidden={!showInspector}
          className={clsx(
            "min-h-0 overflow-hidden border-l border-line-subtle [grid-area:inspector]",
            showInspector && !inspectorDocked && "fixed bottom-(--layout-statusbar-height) right-0 top-(--layout-header-height) z-(--z-drawer) w-[min(var(--layout-inspector-width),100vw)] shadow-overlay",
          )}
        >
          {showInspector ? inspector : null}
        </aside>
        <div className="min-w-0 [grid-area:status]">{statusBar}</div>
      </div>
      {overlays}
      {narrow ? (
        <D.Root open={navOpen} onOpenChange={setNavOpen}>
          <D.Portal>
            <D.Overlay className="fixed inset-0 z-(--z-drawer) bg-scrim animate-overlay-in" />
            <D.Content aria-label={skipLabel} className="fixed inset-y-0 left-0 z-(--z-drawer) w-[min(var(--layout-sidebar-width),85vw)] shadow-overlay outline-none" onClick={() => setNavOpen(false)}>
              <D.Title className="sr-only">Navigation</D.Title>
              {sidebar}
            </D.Content>
          </D.Portal>
        </D.Root>
      ) : null}
    </ShellContext.Provider>
  );
}

