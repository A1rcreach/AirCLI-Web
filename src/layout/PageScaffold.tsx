import type { ReactNode } from "react";
import { clsx } from "clsx";
import { ScrollRegion } from "./ScrollRegion";

interface PageScaffoldProps {
  title: ReactNode;
  description?: ReactNode;
  eyebrow?: ReactNode;
  actions?: ReactNode;
  /** hero：页头带光晕与航迹线（总览、登录等少数页面） */
  hero?: boolean;
  regionLabel: string;
  children: ReactNode;
}

/** 页面骨架：页头随内容滚动，内容区居中、限宽；滚动发生在主区的 ScrollRegion 内，而不是 body。 */
export function PageScaffold({ title, description, eyebrow, actions, hero, regionLabel, children }: PageScaffoldProps) {
  return (
    <ScrollRegion label={regionLabel} id="main-scroll" restorationId="main">
      <div className={clsx("relative", hero && "glow-hero noise")}>
        <div className="mx-auto w-full max-w-(--layout-content-max-width) px-6 pb-16 pt-8 narrow:px-8">
          <header className="relative mb-8 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              {eyebrow ? <p className="type-overline mb-2">{eyebrow}</p> : null}
              <h1 className={clsx(hero ? "type-display" : "type-headline", "text-fg")}>{title}</h1>
              {description ? <p className="mt-2 max-w-2xl text-md text-fg-secondary">{description}</p> : null}
              {hero ? <div className="trail-line mt-5 w-56" /> : null}
            </div>
            {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
          </header>
          {children}
        </div>
      </div>
    </ScrollRegion>
  );
}
