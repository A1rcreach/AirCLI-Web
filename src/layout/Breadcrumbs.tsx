import { Fragment } from "react";
import { ChevronRight } from "lucide-react";
import { clsx } from "clsx";
import { useI18n } from "../i18n/i18n-context";
import { AppLink } from "../navigation";
import { Tooltip } from "../components/base/Tooltip";
import type { BreadcrumbItem } from "./nav-types";

export interface BreadcrumbsProps {
  readonly items: readonly BreadcrumbItem[];
  /** 窄屏下自动折叠中间层级为省略号，保证首级锚点与当前页可见 */
  readonly compact?: boolean;
  /** 在面包屑前绘制前置分隔符（用于衔接 HostSwitcher 或返回按钮） */
  readonly leadingSeparator?: boolean;
}

/**
 * 顶栏单点多层面包屑：
 * - 严格无障碍语义：<nav aria-label> + <ol> + aria-current="page"；
 * - 未加载实体渲染稳定宽度占位骨架，防止布局抖动；
 * - 窄屏超长链自动折叠中间项并附带悬浮完整路径提示。
 */
export function Breadcrumbs({ items, compact = false, leadingSeparator = false }: BreadcrumbsProps) {
  const { t } = useI18n();
  if (items.length === 0) return null;

  const shouldCollapse = compact && items.length > 2;
  const hiddenMiddle = shouldCollapse ? items.slice(1, -1) : [];
  const firstItem = items[0];
  const lastItem = items[items.length - 1];
  const visible = shouldCollapse && firstItem && lastItem ? [firstItem, lastItem] : items;

  return (
    <nav aria-label={t("shell.breadcrumb")} className="flex min-w-0 items-center overflow-hidden">
      <ol className="flex min-w-0 items-center gap-1 text-sm">
        {visible.map((item, idx) => {
          const isLast = idx === visible.length - 1;
          const showSep = idx > 0 || leadingSeparator;
          const showEllipsisAfterFirst = shouldCollapse && idx === 0;
          return (
            <Fragment key={item.id}>
              {showSep ? (
                <li aria-hidden className="shrink-0 text-fg-tertiary/60">
                  <ChevronRight className="size-3.5" />
                </li>
              ) : null}
              <li className={clsx("flex min-w-0 items-center", isLast ? "shrink" : "shrink-0")}>
                {item.loading ? (
                  <span
                    aria-busy="true"
                    aria-label={item.label}
                    className="inline-block h-4 w-20 animate-pulse rounded bg-hover align-middle"
                  />
                ) : item.to && !item.current ? (
                  <AppLink
                    to={item.to}
                    params={item.params}
                    className="max-w-36 truncate rounded-sm px-1 py-0.5 text-fg-secondary transition-colors duration-fast hover:bg-hover hover:text-fg narrow:max-w-44"
                  >
                    {item.label}
                  </AppLink>
                ) : (
                  <span
                    aria-current={item.current || isLast ? "page" : undefined}
                    className={clsx(
                      "truncate px-1 py-0.5",
                      item.current || isLast ? "font-medium text-fg" : "text-fg-tertiary",
                    )}
                  >
                    {item.label}
                  </span>
                )}
              </li>
              {showEllipsisAfterFirst ? (
                <>
                  <li aria-hidden className="shrink-0 text-fg-tertiary/60">
                    <ChevronRight className="size-3.5" />
                  </li>
                  <li className="shrink-0">
                    <Tooltip
                      content={hiddenMiddle.map((m) => m.label).join(" / ")}
                      side="bottom"
                    >
                      <span
                        aria-label={t("shell.breadcrumb.more")}
                        className="inline-flex h-5 items-center rounded-sm px-1 text-xs text-fg-tertiary"
                      >
                        …
                      </span>
                    </Tooltip>
                  </li>
                </>
              ) : null}
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
