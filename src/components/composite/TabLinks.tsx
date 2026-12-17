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

/** 分段导航：每段是一个地址（可分享、可后退），当前段带 aria-current。凹槽轨道 + 浮起的当前段（分段控件质感）；窄屏可横向滑动。子导航、层切换都用它。 */
export function TabLinks({ label, tabs }: { label: string; tabs: readonly TabLink[] }) {
  return (
    <nav aria-label={label} className="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-lg border border-line-subtle bg-inset p-1 shadow-[inset_0_1px_2px_rgb(0_0_0/0.12)]">
      {tabs.map((tab) => (
        <AppLink
          key={tab.key}
          to={tab.to}
          params={tab.params}
          search={tab.search}
          exact
          aria-current={tab.current ? "page" : undefined}
          className={clsx("shrink-0 rounded-md px-3 py-1.5 text-sm transition-[background-color,color,box-shadow] duration-normal ease-out narrow:py-1", tab.current ? "bg-(--card-bg) font-medium text-fg shadow-(--card-shadow)" : "text-fg-tertiary hover:bg-hover hover:text-fg")}
        >
          {tab.label}
        </AppLink>
      ))}
    </nav>
  );
}
