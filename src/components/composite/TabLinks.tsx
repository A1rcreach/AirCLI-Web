import { useId, useLayoutEffect, useRef } from "react";
import { clsx } from "clsx";
import * as m from "motion/react-m";
import { SPRING_SNAPPY } from "../../motion";
import { AppLink, type RouteParams, type RoutePath, type RouteSearch } from "../../routing";

export interface TabLink {
  key: string;
  label: string;
  to: RoutePath;
  params?: RouteParams;
  search?: RouteSearch;
  current: boolean;
}

/** 分段导航：带弹簧滑动胶囊的高质感分段轨道。 */
export function TabLinks({ label, tabs }: { label: string; tabs: readonly TabLink[] }) {
  const rail = useRef<HTMLElement>(null);
  const layoutKey = useId();
  const current = tabs.find((tab) => tab.current)?.key;

  useLayoutEffect(() => {
    const el = rail.current;
    const on = el?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!el || !on) return;
    const left = on.offsetLeft - el.offsetLeft;
    if (left < el.scrollLeft || left + on.offsetWidth > el.scrollLeft + el.clientWidth) {
      el.scrollLeft = Math.max(0, left - (el.clientWidth - on.offsetWidth) / 2);
    }
  }, [current]);

  return (
    <nav
      ref={rail}
      aria-label={label}
      className="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-lg border border-line-subtle bg-inset p-1 shadow-[inset_0_1px_2px_rgb(0_0_0/0.12)]"
    >
      {tabs.map((tab) => (
        <AppLink
          key={tab.key}
          to={tab.to}
          params={tab.params}
          search={tab.search}
          exact
          aria-current={tab.current ? "page" : undefined}
          className={clsx(
            "relative shrink-0 rounded-md px-3 py-1.5 text-sm transition-colors duration-fast ease-out narrow:py-1",
            tab.current ? "font-medium text-fg" : "text-fg-tertiary hover:text-fg",
          )}
        >
          {tab.current ? (
            <m.span
              layoutId={`tab-pill-${layoutKey}`}
              transition={SPRING_SNAPPY}
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-md bg-(--card-bg) shadow-(--card-shadow)"
            />
          ) : null}
          <span className="relative z-1">{tab.label}</span>
        </AppLink>
      ))}
    </nav>
  );
}
