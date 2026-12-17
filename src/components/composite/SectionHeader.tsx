import type { ReactNode } from "react";

/** 区块头：区块标题（比页面标题低两档）+ 一句说明 + 计数，右侧放区块级操作。页面里的分区统一用它。 */
export function SectionHeader({ title, description, count, actions, id }: { title: ReactNode; description?: ReactNode; count?: ReactNode; actions?: ReactNode; id?: string }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h2 id={id} className="type-section flex items-baseline gap-2 text-fg">
          {title}
          {count !== undefined ? <span className="font-mono text-xs font-normal text-fg-tertiary">{count}</span> : null}
        </h2>
        {description ? <p className="mt-1 max-w-3xl text-xs text-fg-tertiary">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
