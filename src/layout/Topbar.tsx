import type { ReactNode } from "react";
import * as Motion from "motion/react-m";
import { ArrowLeft, Home, Menu, PanelRight, Search } from "lucide-react";
import { clsx } from "clsx";
import { useI18n } from "../i18n/i18n-context";
import { SPRING_SNAPPY } from "../runtime/motion";
import { Kbd } from "../components/base/Kbd";
import { Tooltip } from "../components/base/Tooltip";
import { AppLink, useRouteHistory } from "../navigation";
import { BrandMark, BrandWordmark } from "../brand";
import { useShell } from "./shell-context";
import { HostSwitcher } from "./HostSwitcher";
import { AppearancePopover } from "./AppearancePopover";
import { Breadcrumbs } from "./Breadcrumbs";
import type { BreadcrumbItem, GlobalNavItem, ShellScopeKind } from "./nav-types";

export interface TopbarProps {
  /** 当前外框作用域：global（极简无侧栏）、host（单机工作区）、governance（平台治理）、account（个人设置） */
  scope?: ShellScopeKind;
  /** 全局态顶栏的主导航入口（首页 / 大盘 / 平台治理） */
  globalNav?: readonly GlobalNavItem[];
  /** 单机态时的目标主机 ID */
  hostId?: string;
  /** 由统一声明式导航树投影生成的多层面包屑 */
  breadcrumbs?: readonly BreadcrumbItem[];
  /** 是否有侧栏（决定窄屏时是否显示侧栏抽屉按钮） */
  hasSidebar?: boolean;
  /** 右侧通知铃铛插槽 */
  notifications?: ReactNode;
  /** 右侧账号菜单插槽 */
  account?: ReactNode;
}

/**
 * 双态极简顶栏：
 * - 全局态：左 品牌 + 首页 / 大盘 / 平台治理 ｜ 中 ⌘K 命令搜索 ｜ 右 通知、外观弹层、详情面板、账号
 * - 单机态：左 动态返回锚点 / HostSwitcher › 多层面包屑 ｜ 中/右同全局态
 * - 治理/个人态：左 动态返回锚点 › 多层面包屑 ｜ 中/右同全局态
 */
export function Topbar({
  scope = "global",
  globalNav = [],
  hostId,
  breadcrumbs = [],
  hasSidebar = false,
  notifications,
  account,
}: TopbarProps) {
  const { t } = useI18n();
  const { setCommandOpen, inspectorOpen, setInspectorOpen, setNavOpen, narrow } = useShell();
  const currentTitle =
    breadcrumbs[breadcrumbs.length - 1]?.label ??
    globalNav.find((item) => item.active)?.title;
  const { previousEntry, goBack } = useRouteHistory(currentTitle);
  const isBackToBusinessPage =
    previousEntry !== null && previousEntry.pathname !== "/overview" && previousEntry.pathname !== "/";
  const defaultClassName = "flex h-full items-center gap-2 border-b border-line-subtle px-3 narrow:border-b-0 narrow:px-4";

  const returnAnchor = isBackToBusinessPage ? (
    <Tooltip
      content={
        previousEntry.title
          ? t("shell.backTo", { target: previousEntry.title })
          : t("shell.back")
      }
      side="bottom"
    >
      <button
        type="button"
        onClick={() => goBack("/overview")}
        className="group inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-fg-secondary transition-colors duration-fast hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <ArrowLeft
          aria-hidden
          className="size-3.5 transition-transform duration-fast group-hover:-translate-x-0.5"
        />
        <span className="hidden narrow:inline">{t("shell.back")}</span>
      </button>
    </Tooltip>
  ) : (
    <AppLink
      to="/overview"
      aria-label={t("shell.home")}
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-fg-secondary transition-colors duration-fast hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <Home aria-hidden className="size-4" />
    </AppLink>
  );

  const content = (
    <>
      {narrow && hasSidebar ? (
        <button
          type="button"
          aria-label={t("shell.openNav")}
          onClick={() => setNavOpen(true)}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-sm text-fg-secondary transition-colors duration-fast hover:bg-hover hover:text-fg"
        >
          <Menu aria-hidden className="size-5" />
        </button>
      ) : null}

      {/* 左侧作用域锚点与统一多层面包屑 */}
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
        {scope === "global" ? (
          <>
            <AppLink
              to="/overview"
              aria-label="AirCreach"
              className="inline-flex shrink-0 items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <BrandMark size={24} />
              <BrandWordmark size={11} className="hidden text-fg narrow:inline-flex" />
            </AppLink>

            {globalNav.length > 0 ? (
              <nav aria-label="AirCreach" className="flex items-center gap-0.5 rounded-full border border-line-subtle bg-surface/70 p-0.5">
                {globalNav.map((item) =>
                  item.disabledReason ? (
                    <Tooltip key={item.id} content={item.disabledReason} side="bottom">
                      <span
                        role="link"
                        aria-disabled="true"
                        aria-description={item.disabledReason}
                        tabIndex={0}
                        className="inline-flex h-7 cursor-not-allowed items-center rounded-full px-3 text-xs text-fg-tertiary/60"
                      >
                        {item.title}
                      </span>
                    </Tooltip>
                  ) : (
                    <AppLink
                      key={item.id}
                      to={item.path}
                      className={clsx(
                        "relative inline-flex h-7 items-center rounded-full px-3 text-xs transition-colors duration-fast",
                        item.active ? "font-medium text-fg" : "text-fg-secondary hover:text-fg",
                      )}
                    >
                      {item.active ? (
                        <Motion.span
                          layoutId="global-nav-pill"
                          transition={SPRING_SNAPPY}
                          aria-hidden
                          className="absolute inset-0 rounded-full bg-raised shadow-xs ring-1 ring-line-subtle"
                        />
                      ) : null}
                      <span className="relative z-10">{item.title}</span>
                    </AppLink>
                  ),
                )}
              </nav>
            ) : null}
          </>
        ) : scope === "host" && hostId ? (
          <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
            {returnAnchor}
            <span aria-hidden className="text-fg-disabled">/</span>
            <HostSwitcher hostId={hostId} />
            <Breadcrumbs items={breadcrumbs} compact={narrow} leadingSeparator />
          </div>
        ) : (
          <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
            {returnAnchor}
            <Breadcrumbs items={breadcrumbs} compact={narrow} leadingSeparator />
          </div>
        )}
      </div>

      {/* 中部 ⌘K 命令搜索 */}
      <div className="flex shrink-0 items-center">
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          aria-label={t("shell.search")}
          className="inline-flex h-8 items-center gap-2 rounded-full border border-line-subtle bg-(--stage-bg)/80 px-3 text-xs text-fg-tertiary transition-colors duration-fast hover:border-line hover:text-fg compact:w-56 wide:w-64"
        >
          <Search aria-hidden className="size-3.5 shrink-0" />
          <span className="hidden flex-1 truncate text-left compact:inline">{t("shell.search")}</span>
          <span className="hidden compact:inline-flex"><Kbd>⌘K</Kbd></span>
        </button>
      </div>

      {/* 右侧统一操作区：通知、外观偏好弹层、详情面板、账号 */}
      <div className="flex shrink-0 items-center gap-1.5">
        {notifications}
        <AppearancePopover />
        <Tooltip content={t("shell.toggleInspector")} side="bottom">
          <button
            type="button"
            aria-label={t("shell.toggleInspector")}
            aria-pressed={inspectorOpen}
            onClick={() => setInspectorOpen(!inspectorOpen)}
            className={clsx(
              "inline-flex size-8 items-center justify-center rounded-sm transition-colors duration-fast hover:bg-hover",
              inspectorOpen ? "bg-active text-accent-fg" : "text-fg-tertiary hover:text-fg",
            )}
          >
            <PanelRight aria-hidden className="size-4" />
          </button>
        </Tooltip>
        {account}
      </div>
    </>
  );

  return (
    <header
      data-surface="chrome"
      data-part="topbar"
      data-narrow={narrow ? "true" : undefined}
      className={defaultClassName}
    >
      {content}
    </header>
  );
}
