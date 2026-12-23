import { createElement, lazy, Suspense, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { SPRING_DRAWER } from "../primitive/motion";
import { layoutPx } from "./layout-size";
import { SplitResizeHandle } from "../primitive/SplitResizeHandle";
import { useSplitSize } from "../primitive/split-size";
import { useI18n } from "../i18n/i18n-context";
import { useShortcut } from "../primitive/keyboard";
import { Dialog as D } from "radix-ui";
import { clsx } from "clsx";
import { ShellContext, type InspectorMeta } from "./shell-context";
import { BREAKPOINTS, useViewportWidth } from "../primitive/viewport";
import { StageView } from "../motion";
import { useNodeScope } from "../node-scope";
import { useOptionalTheme, useThemeStage } from "../theme/theme-context";
import { useHydrationSnapshot, useRenderQualitySnapshot } from "../primitive/perf";
import type { ShellScopeKind } from "./nav-types";
import { FilmGradeOverlay } from "../components/visual";

const LazyAuroraShaderStage = lazy(() =>
  import("../components/visual/AuroraShaderStage").then((mod) => ({ default: mod.AuroraShaderStage })),
);

interface AppShellProps {
  /** 侧栏插槽：全局态不传（彻底无常驻侧栏，100% 宽度留给主舞台）；单机态与治理态传入平铺侧栏 */
  sidebar?: ReactNode;
  /** 窄屏抽屉用侧栏（传入时在窄屏下可抽屉展开） */
  drawerSidebar?: ReactNode;
  topbar: ReactNode;
  statusBar: ReactNode;
  inspector?: ReactNode;
  /** 命令面板等浮层，挂在外框之外 */
  overlays?: ReactNode;
  skipLabel: string;
  /** 当前作用域（global / host / governance） */
  scope?: ShellScopeKind;
  /** 当前视图标识：变化时主区内容做一次视图切换入场 */
  viewKey?: string;
  children: ReactNode;
}

/**
 * 双态作用域应用外框：100dvh CSS Grid，整页不滚动。
 * - 全局态：无侧栏（sidebarWidth = 0），100% 宽度给主舞台
 * - 单机态 / 治理态：极简平铺侧栏 + 主舞台 + 可选停靠/浮层 Inspector
 */
export function AppShell({
  sidebar,
  drawerSidebar,
  topbar,
  statusBar,
  inspector,
  overlays,
  skipLabel,
  scope = "global",
  viewKey,
  children,
}: AppShellProps) {
  const { t } = useI18n();
  const width = useViewportWidth();
  const inspectorSplit = useSplitSize("inspector", {
    defaultPx: layoutPx("--layout-inspector-width", 368),
    min: 280,
    max: 640,
  });
  const { isRemote } = useNodeScope();
  const stageRenderer = useThemeStage();
  const themeState = useOptionalTheme();
  const hydration = useHydrationSnapshot();
  const quality = useRenderQualitySnapshot();
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [sidebarPreference, setSidebarCollapsed] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [inspectorHost, setInspectorHost] = useState<HTMLElement | null>(null);
  const [inspectorMeta, setInspectorMeta] = useState<InspectorMeta | null>(null);
  const narrow = width < BREAKPOINTS.narrow;
  const hasSidebar = Boolean(sidebar);
  const sidebarCollapsed = sidebarPreference || (width < BREAKPOINTS.compact && !narrow);
  const inspectorDocked = width >= BREAKPOINTS.inspector;

  useShortcut("shell.command", "mod+k", () => setCommandOpen((open) => !open));
  useShortcut("shell.sidebar", "mod+\\", () => {
    if (hasSidebar) setSidebarCollapsed((c) => !c);
  });
  useShortcut("shell.inspector", "mod+.", () => setInspectorOpen((o) => !o));

  const state = useMemo(
    () => ({
      inspectorOpen,
      setInspectorOpen,
      sidebarCollapsed,
      setSidebarCollapsed,
      commandOpen,
      setCommandOpen,
      navOpen,
      setNavOpen,
      narrow,
      inspectorHost,
      setInspectorHost,
      inspectorMeta,
      setInspectorMeta,
    }),
    [inspectorOpen, sidebarCollapsed, commandOpen, navOpen, narrow, inspectorHost, inspectorMeta],
  );

  const showInspector = Boolean(inspector) && inspectorOpen;
  const sidebarWidth =
    !hasSidebar || narrow
      ? 0
      : sidebarCollapsed
        ? layoutPx("--layout-sidebar-width-collapsed", 58)
        : layoutPx("--layout-sidebar-width", 232);
  const inspectorDockedOpen = showInspector && inspectorDocked;
  const inspectorOverlay = showInspector && !inspectorDocked && !narrow;
  const sidebarStateAttr = !hasSidebar ? "none" : narrow ? "drawer" : sidebarCollapsed ? "collapsed" : "expanded";

  return (
    <ShellContext.Provider value={state}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-(--z-tooltip) focus:rounded-sm focus:bg-accent focus:px-3 focus:py-1.5 focus:text-fg-on-accent"
      >
        {skipLabel}
      </a>
      <div
        data-app-shell=""
        data-scope={scope}
        data-sidebar={sidebarStateAttr}
        data-inspector={showInspector ? (inspectorDocked ? "docked" : "overlay") : "closed"}
        className="grid h-dvh w-full overflow-hidden bg-page"
        style={{
          gridTemplateColumns: "auto minmax(0, 1fr) auto",
          gridTemplateRows: "var(--layout-header-height) minmax(0, 1fr) var(--layout-statusbar-height)",
          gridTemplateAreas: '"sidebar topbar topbar" "sidebar main inspector" "status status status"',
        }}
      >
        <div aria-hidden data-stage-backdrop="" className="ac-stage-backdrop" />
        {stageRenderer && themeState ? (
          <div aria-hidden data-part="theme-stage" className="pointer-events-none absolute inset-0 -z-1 overflow-hidden">
            {createElement(stageRenderer, { manifest: themeState.manifest, materialTier: themeState.materialTier })}
          </div>
        ) : null}
        <m.div
          className={clsx("min-h-0 overflow-hidden [grid-area:sidebar]", (!hasSidebar || narrow) && "invisible")}
          initial={false}
          animate={{ width: sidebarWidth }}
          transition={SPRING_DRAWER}
        >
          {hasSidebar && !narrow ? sidebar : null}
        </m.div>
        <div className="min-w-0 [grid-area:topbar]">{topbar}</div>
        <main
          id="main"
          data-surface="canvas"
          tabIndex={-1}
          className={clsx(
            "relative flex min-h-0 min-w-0 flex-col overflow-hidden bg-(--stage-bg) outline-none [--scroll-fade:var(--stage-bg)] [grid-area:main]",
            hasSidebar && "narrow:border-l narrow:border-line-subtle/60",
            isRemote && "narrow:border-accent/35",
          )}
        >
          {hydration.auroraInteractiveReady && !quality.shaderSuspended ? (
            <Suspense fallback={null}>
              <LazyAuroraShaderStage />
            </Suspense>
          ) : null}
          <div aria-hidden data-part="stage-aurora" className="ac-stage-aurora">
            <span className="ac-stage-aurora-a" />
            <span className="ac-stage-aurora-b" />
            <svg
              className="ac-stage-aurora-svg"
              viewBox="0 0 1440 900"
              fill="none"
              preserveAspectRatio="xMidYMid slice"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <linearGradient id="ac-silk-primary" x1="120" y1="80" x2="1320" y2="540" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="var(--brand-ribbon-start)" stopOpacity="0" />
                  <stop offset="28%" stopColor="var(--brand-ribbon-start)" stopOpacity="0.52" />
                  <stop offset="56%" stopColor="var(--brand-ribbon-mid)" stopOpacity="0.58" />
                  <stop offset="82%" stopColor="var(--brand-ribbon-end)" stopOpacity="0.44" />
                  <stop offset="100%" stopColor="var(--brand-highlight)" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="ac-silk-secondary" x1="1360" y1="140" x2="160" y2="760" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="var(--brand-ribbon-end)" stopOpacity="0" />
                  <stop offset="35%" stopColor="var(--brand-highlight)" stopOpacity="0.34" />
                  <stop offset="68%" stopColor="var(--brand-ribbon-mid)" stopOpacity="0.38" />
                  <stop offset="100%" stopColor="var(--brand-ribbon-start)" stopOpacity="0" />
                </linearGradient>
                <filter id="ac-silk-blur" filterUnits="userSpaceOnUse" x="-200" y="-200" width="1840" height="1300">
                  <feGaussianBlur stdDeviation="36" />
                </filter>
              </defs>
              <path
                d="M-80 280 C 240 120, 560 420, 920 210 C 1160 70, 1340 190, 1520 110"
                stroke="url(#ac-silk-primary)"
                strokeWidth="128"
                strokeLinecap="round"
                filter="url(#ac-silk-blur)"
              />
              <path
                d="M-60 640 C 310 490, 680 700, 1060 450 C 1260 320, 1400 380, 1540 310"
                stroke="url(#ac-silk-secondary)"
                strokeWidth="104"
                strokeLinecap="round"
                filter="url(#ac-silk-blur)"
              />
              <path
                d="M-40 272 C 260 118, 570 408, 930 202 C 1170 66, 1345 182, 1520 106"
                stroke="url(#ac-silk-primary)"
                strokeWidth="6"
                strokeOpacity="0.48"
                strokeLinecap="round"
              />
            </svg>
          </div>
          {isRemote ? (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px bg-gradient-to-r from-transparent via-accent/70 to-transparent"
            />
          ) : null}
          <StageView viewKey={viewKey} className="relative z-1 flex min-h-0 min-w-0 flex-1 flex-col">
            {children}
          </StageView>
        </main>
        <AnimatePresence>
          {showInspector && narrow ? (
            <m.div
              key="inspector-scrim"
              aria-hidden
              className="fixed inset-0 z-(--z-drawer) bg-scrim"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => (inspectorMeta ? inspectorMeta.onClose() : setInspectorOpen(false))}
            />
          ) : null}
        </AnimatePresence>
        <m.aside
          aria-hidden={!showInspector}
          initial={false}
          animate={{ width: inspectorDockedOpen ? inspectorSplit.size : inspectorDocked ? 0 : "auto" }}
          transition={inspectorSplit.isDragging ? { duration: 0 } : SPRING_DRAWER}
          className={clsx(
            "relative min-h-0 overflow-hidden [grid-area:inspector]",
            inspectorOverlay &&
              "fixed right-0 top-(--layout-header-height) bottom-(--layout-statusbar-height) z-(--z-drawer) border-l border-line bg-overlay shadow-overlay backdrop-blur-(--surface-blur)",
            showInspector && narrow &&
              "fixed inset-x-0 bottom-0 z-(--z-drawer) max-h-[75dvh] rounded-t-xl border-t border-line bg-overlay shadow-overlay backdrop-blur-(--surface-blur)",
          )}
          style={inspectorOverlay ? { width: inspectorSplit.size } : undefined}
        >
          {inspectorDockedOpen ? (
            <SplitResizeHandle
              value={inspectorSplit.size}
              min={280}
              max={640}
              direction="left"
              label={t("split.resizeInspector")}
              onChange={inspectorSplit.setSize}
              onReset={inspectorSplit.reset}
              onDraggingChange={inspectorSplit.setIsDragging}
              className="absolute inset-y-0 left-0"
            />
          ) : null}
          {showInspector ? inspector : null}
        </m.aside>
        <div className="min-w-0 [grid-area:status]">{statusBar}</div>
      </div>

      {/* 窄屏抽屉式导航（仅在单机态与治理态启用） */}
      {hasSidebar ? (
        <D.Root open={narrow && navOpen} onOpenChange={setNavOpen}>
          <D.Portal>
            <D.Overlay className="fixed inset-0 z-(--z-drawer) bg-scrim animate-fade-in" />
            <D.Content
              aria-describedby={undefined}
              className="fixed inset-y-0 left-0 z-(--z-drawer) w-(--layout-sidebar-width) border-r border-(--overlay-border) bg-(--overlay-bg) shadow-(--overlay-shadow) backdrop-blur-(--surface-blur) animate-slide-in-left"
            >
              <D.Title className="sr-only">AirCreach</D.Title>
              {drawerSidebar ?? sidebar}
            </D.Content>
          </D.Portal>
        </D.Root>
      ) : null}

      {overlays}
      <FilmGradeOverlay />
    </ShellContext.Provider>
  );
}
