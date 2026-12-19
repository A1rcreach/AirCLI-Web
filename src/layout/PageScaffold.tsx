import type { ReactNode } from "react";
import { clsx } from "clsx";
import { ScrollRegion } from "./ScrollRegion";

interface PageScaffoldProps {
  title?: ReactNode;
  /** 隐藏页头（用于产品首页第一层直接呈现核心内容） */
  hideHeader?: boolean;
  description?: ReactNode;
  /** 分区标签（导航分组名）：hero 模式下作为眉标，紧凑模式下作为标题前轻量上下文 */
  eyebrow?: ReactNode;
  /** 标题旁/下的精简状态摘要（状态胶囊、计数）；不放操作 */
  meta?: ReactNode;
  actions?: ReactNode;
  /** 页头底缘轻盈页内标签槽位：用于同一导航域下的页内子视图一步切换（如服务清单 / 主机发现） */
  tabs?: ReactNode;
  /** 吸顶工具栏槽位：放置局部筛选条、子视图切换或搜索栏，滚动时吸顶保持可及 */
  toolbar?: ReactNode;
  /** hero：克制的态势页头，仅总览等少数展示页使用（高度压紧至 ~100–120px） */
  hero?: boolean;
  regionLabel: string;
  children: ReactNode;
}

const COLUMN = "mx-auto w-full max-w-(--layout-content-max-width) px-5 narrow:px-8";

/**
 * 页面骨架：默认采用紧凑工作台页头（约 56–72px），把首屏留给核心数据与高频操作；
 * 域内子视图可通过 tabs 槽位挂在页头底缘；长列表与巡检页可通过 toolbar 槽位挂载吸顶工具栏。
 */
export function PageScaffold({ title, description, eyebrow, meta, actions, tabs, toolbar, hero, hideHeader, regionLabel, children }: PageScaffoldProps) {
  return (
    <ScrollRegion label={regionLabel} id="main-scroll" restorationId="main">
      {hideHeader ? null : hero ? (
        <header data-page-head="" className="relative isolate overflow-hidden border-b border-line-subtle bg-(image:--page-head-bg) material-glow material-noise">
          <div aria-hidden data-head-glow="" className="ac-page-head-glow" />
          <div aria-hidden className="material-contour pointer-events-none absolute inset-0 -z-10 opacity-60 [mask-image:linear-gradient(90deg,transparent,black_70%)]" />
          <div className={clsx(COLUMN, tabs ? "pt-4 pb-1 narrow:pt-5 short:pt-3" : "py-4 narrow:py-5 short:py-3")}>
            {eyebrow ? (
              <p className="type-overline mb-1.5 flex items-center gap-2 short:mb-1">
                <span aria-hidden className="h-px w-4 bg-(image:--brand-trail)" />
                {eyebrow}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5">
              <div className="min-w-0 max-w-3xl">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h1 className="type-headline short:type-title text-fg">{title}</h1>
                  {meta ? <div className="flex flex-wrap items-center gap-2">{meta}</div> : null}
                </div>
                {description ? <p className="mt-1 text-sm text-fg-secondary short:truncate">{description}</p> : null}
              </div>
              {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
            </div>
          </div>
          {tabs ? (
            <div className={clsx(COLUMN, "-mb-px pt-1")}>{tabs}</div>
          ) : null}
        </header>
      ) : (
        <header data-page-head="" className="relative isolate overflow-hidden border-b border-line-subtle bg-(image:--page-head-bg)">
          <div aria-hidden data-head-glow="" className="ac-page-head-glow" />
          <div className={clsx(COLUMN, tabs ? "pt-3 pb-1 narrow:pt-3.5 short:pt-2.5" : "py-3 narrow:py-3.5 short:py-2.5")}>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  {eyebrow && eyebrow !== title ? (
                    <span className="hidden items-center gap-1.5 text-2xs font-medium tracking-caps text-fg-tertiary narrow:inline-flex">
                      <span aria-hidden className="h-px w-3 bg-(image:--brand-trail)" />
                      {eyebrow}
                    </span>
                  ) : null}
                  <h1 className="type-title truncate text-fg">{title}</h1>
                  {meta ? <div className="flex flex-wrap items-center gap-2">{meta}</div> : null}
                </div>
                {description ? <p className="mt-0.5 truncate text-xs text-fg-tertiary short:hidden">{description}</p> : null}
              </div>
              {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
            </div>
          </div>
          {tabs ? (
            <div className={clsx(COLUMN, "-mb-px pt-0.5")}>{tabs}</div>
          ) : null}
        </header>
      )}
      {toolbar ? (
        <div className="sticky top-0 z-20 border-b border-line-subtle bg-stage/88 backdrop-blur-md">
          <div className={clsx(COLUMN, "py-2.5")}>{toolbar}</div>
        </div>
      ) : null}
      <div className={clsx(COLUMN, "pb-14 pt-4 narrow:pt-5 short:pt-3")}>{children}</div>
    </ScrollRegion>
  );
}
