import { clsx } from "clsx";
import { AppLink, type RouteParams, type RoutePath, type RouteSearch } from "../../routing";

export interface TabLink {
  key: string;
  label: string;
  to: RoutePath;
  params?: RouteParams;
  search?: RouteSearch;
  current: boolean;
}

/** 分段导航：每段是一个地址（可分享、可后退），当前段带 aria-current。子导航、层切换都用它。 */
export function TabLinks({ label, tabs }: { label: string; tabs: readonly TabLink[] }) {
  return (
    <nav aria-label={label} className="inline-flex rounded-md border border-line-subtle bg-surface p-0.5">
      {tabs.map((tab) => (
        <AppLink
          key={tab.key}
          to={tab.to}
          params={tab.params}
          search={tab.search}
          exact
          aria-current={tab.current ? "page" : undefined}
          className={clsx("rounded-sm px-3 py-1 text-sm transition-colors duration-fast", tab.current ? "bg-selected font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-border-default)]" : "text-fg-tertiary hover:bg-hover hover:text-fg")}
        >
          {tab.label}
        </AppLink>
      ))}
    </nav>
  );
}
