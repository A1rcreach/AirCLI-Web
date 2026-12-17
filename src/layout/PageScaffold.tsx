import type { ReactNode } from "react";
import { clsx } from "clsx";
import { ScrollRegion } from "./ScrollRegion";

interface PageScaffoldProps {
  title: ReactNode;
  description?: ReactNode;
  /** 分区标签（导航分组名）：标题上方的小号上下文 */
  eyebrow?: ReactNode;
  /** 标题下的精简状态摘要（几枚状态胶囊、计数）；不放操作 */
  meta?: ReactNode;
  actions?: ReactNode;
  /** hero：页头带品牌光晕、噪点与航迹线（总览等少数页面） */
  hero?: boolean;
  regionLabel: string;
  children: ReactNode;
}

const COLUMN = "mx-auto w-full max-w-(--layout-content-max-width) px-5 narrow:px-8";

/**
 * 页面骨架：页头色带（分区标签 → 标题 → 说明 → 状态摘要，右侧主操作）与内容区用发丝线分开，是整页的视觉锚点；
 * 页头随内容一起滚动，滚动发生在舞台内的 ScrollRegion 里，而不是 body。
 */
export function PageScaffold({ title, description, eyebrow, meta, actions, hero, regionLabel, children }: PageScaffoldProps) {
  return (
    <ScrollRegion label={regionLabel} id="main-scroll" restorationId="main">
      <header className={clsx("relative isolate overflow-hidden border-b border-line-subtle bg-(image:--page-head-bg)", hero && "glow-hero noise")}>
        {hero ? <div aria-hidden className="contour pointer-events-none absolute inset-0 -z-10 opacity-70 [mask-image:linear-gradient(90deg,transparent,black_70%)]" /> : null}
        <div className={clsx(COLUMN, hero ? "pb-8 pt-9 narrow:pt-11" : "pb-6 pt-7", "short:pb-4 short:pt-4 narrow:short:pt-5")}>
          {eyebrow ? (
            <p className="type-overline mb-3 flex items-center gap-2 short:mb-1.5">
              <span aria-hidden className="h-px w-5 bg-(image:--brand-trail)" />
              {eyebrow}
            </p>
          ) : null}
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 short:gap-y-2">
            <div className="min-w-0 max-w-3xl">
              <h1 className={clsx(hero ? "type-display short:type-headline" : "type-headline short:type-title", "text-fg")}>{title}</h1>
              {description ? <p className="mt-2 text-md text-fg-secondary short:mt-1 short:truncate short:text-sm">{description}</p> : null}
            </div>
            {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
          </div>
          {meta ? <div className="mt-4 flex flex-wrap items-center gap-2 short:mt-2.5">{meta}</div> : null}
          {hero ? <div aria-hidden className="trail-line mt-6 w-56 short:hidden" /> : null}
        </div>
      </header>
      <div className={clsx(COLUMN, "pb-16 pt-6 narrow:pt-7 short:pt-4")}>{children}</div>
    </ScrollRegion>
  );
}
