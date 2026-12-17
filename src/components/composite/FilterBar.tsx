import type { ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Disclosure } from "../base/Disclosure";

interface FilterBarProps {
  /** 主搜索（SearchInput）：占满剩余宽度 */
  search?: ReactNode;
  /** 高频筛选（Select variant="filter"、开关）：顺手内联在搜索旁 */
  children?: ReactNode;
  /** 低频筛选：收进“更多筛选”展开区；hint 写明里面有几项正在生效，open 时默认展开 */
  more?: { label: string; hint?: string; open?: boolean; content: ReactNode };
  label: string;
}

/** 列表工具条：搜索 + 高频筛选一行排开（窄屏换行），低频筛选渐进展开。列表页统一用它，不再把带标签的表单字段铺满一屏。 */
export function FilterBar({ search, children, more, label }: FilterBarProps) {
  return (
    <div role="search" aria-label={label} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {search ? <div className="min-w-0 grow basis-full narrow:basis-0 narrow:min-w-56">{search}</div> : null}
        {children}
      </div>
      {more ? (
        <Disclosure summary={more.label} hint={more.hint} defaultOpen={more.open} icon={<SlidersHorizontal aria-hidden className="size-3.5" />}>
          <div className="grid grid-cols-1 gap-3 rounded-(--card-radius) border border-line-subtle bg-inset/40 p-4 narrow:grid-cols-2 compact:grid-cols-3">{more.content}</div>
        </Disclosure>
      ) : null}
    </div>
  );
}
