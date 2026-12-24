import { createElement, type ReactNode } from "react";
import * as Motion from "motion/react-m";
import { ArrowLeft, Menu, PanelRight, Search } from "lucide-react";
import { clsx } from "clsx";
import { useI18n } from "../i18n/i18n-context";
import { useThemeSkin } from "../theme/theme-context";
import { SPRING_SNAPPY } from "../motion";
import { Kbd } from "../components/base/Kbd";
import { Tooltip } from "../components/base/Tooltip";
import { AppLink } from "../routing";
import { BrandMark, BrandWordmark } from "../brand";
import type { MessageKey } from "../i18n/locale";
import { useShell } from "./shell-context";
import { HostSwitcher } from "./HostSwitcher";
import { AppearancePopover } from "./AppearancePopover";
import type { GlobalNavItem, ShellScopeKind } from "./nav-types";

const SCOPE_BREADCRUMB_TITLE: Partial<Record<ShellScopeKind, MessageKey>> = {
  governance: "nav.global.governance",
  account: "nav.account.scope",
};

export interface TopbarProps {
  /** 当前外框作用域：global（极简无侧栏）、host（单机工作区）、governance（平台治理） */
  scope?: ShellScopeKind;
  /** 全局态顶栏的 3 个主导航入口（总览 / 大盘 / 平台治理） */
  globalNav?: readonly GlobalNavItem[];
  /** 单机态时的目标主机 ID */
  hostId?: string;
  /** 是否有侧栏（决定窄屏时是否显示侧栏抽屉按钮） */
  hasSidebar?: boolean;
  /** 右侧通知铃铛插槽 */
  notifications?: ReactNode;
  /** 右侧账号菜单插槽 */
  account?: ReactNode;
}

/**
 * 双态极简顶栏：
 * - 全局态：左 品牌 + 总览 / 大盘 / 平台治理 ｜ 中 ⌘K 命令搜索 ｜ 右 通知、外观弹层、详情面板、账号
 * - 单机态：左 ← 全部主机 / ‹ [标识] 主机名 [在线] ▾ › ｜ 中/右同全局态
 * - 治理态：左 ← 返回 / 平台治理 ｜ 中/右同全局态
 */
export function Topbar({
  scope = "global",
  globalNav = [],
  hostId,
  hasSidebar = false,
  notifications,
  account,
}: TopbarProps) {
  const { t } = useI18n();
  const { setCommandOpen, inspectorOpen, setInspectorOpen, setNavOpen, narrow } = useShell();
  const topbarChromeSkin = useThemeSkin("topbarChrome");
  const breadcrumbTitleKey = SCOPE_BREADCRUMB_TITLE[scope];
  const defaultClassName = "flex h-full items-center gap-2 border-b border-line-subtle px-3 narrow:border-b-0 narrow:px-4";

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

      {/* 左侧作用域锚点 */}
      <div className="flex min-w-0 flex-1 items-center gap-3 overflow-hidden">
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
                        className="inline-flex h-7 cursor-not-allowed items-center rounded-full px-3 text-xs text-fg-disabled"
                      >
                        {item.title}
                      </span>
                    </Tooltip>
                  ) : (
                    <AppLink
                      key={item.id}
                      to={item.path}
                      data-sound="switch"
                      aria-current={item.active ? "page" : undefined}
                      className={clsx(
                        "relative inline-flex h-7 items-center rounded-full px-3 text-xs transition-colors duration-fast outline-none focus-visible:ring-2 focus-visible:ring-accent",
                        item.active ? "font-medium text-fg" : "text-fg-secondary hover:text-fg",
                      )}
                    >
                      {item.active ? (
                        <Motion.span
                          layoutId="topbar-global-pill"
                          transition={SPRING_SNAPPY}
                          aria-hidden
                          className="absolute inset-0 -z-1 rounded-full bg-(--card-bg) shadow-(--card-shadow) ring-1 ring-line-subtle/60"
                        />
                      ) : null}
                      <span>{item.title}</span>
                    </AppLink>
                  ),
                )}
              </nav>
            ) : null}
          </>
        ) : null}

        {scope === "host" && hostId ? <HostSwitcher hostId={hostId} /> : null}

        {breadcrumbTitleKey ? (
          <div className="flex min-w-0 items-center gap-1.5 text-sm">
            <AppLink
              to="/overview"
              exact
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-fg-secondary transition-colors duration-fast hover:bg-hover hover:text-fg"
            >
              <ArrowLeft aria-hidden className="size-3.5" />
              <span>{t("shell.governance.back")}</span>
            </AppLink>
            <span aria-hidden className="text-fg-disabled">/</span>
            <span className="truncate font-display text-sm font-medium tracking-tight text-fg">
              {t(breadcrumbTitleKey)}
            </span>
          </div>
        ) : null}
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

  if (topbarChromeSkin) {
    return createElement(topbarChromeSkin, {
      surface: "chrome",
      part: "topbar",
      narrow,
      defaultClassName,
      children: content,
    });
  }

  return (
    <header data-surface="chrome" data-part="topbar" className={defaultClassName}>
      {content}
    </header>
  );
}
