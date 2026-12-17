import type { ReactNode } from "react";
import { TriangleAlert } from "lucide-react";

/**
 * 详情里的一组信息：小号标题 + 内容的分组卡（审计、账号、角色、凭证等详情共用）。
 * 把一长串键值切成“摘要 / 依据 / 过程”几块，手机上一眼能分出层次，拇指滑动时有落点。
 */
export function DetailSection({ title, icon, aside, children }: { title: string; icon?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-lg border border-line-subtle bg-(--card-bg) px-3.5 py-3 shadow-highlight">
      <header className="mb-2.5 flex min-h-5 items-center gap-2">
        <h3 className="type-overline flex items-center gap-1.5">
          {icon ? <span className="text-accent-fg [&>svg]:size-3.5">{icon}</span> : null}
          {title}
        </h3>
        {aside ? <span className="ml-auto flex min-w-0 items-center gap-1.5 text-xs text-fg-tertiary">{aside}</span> : null}
      </header>
      {children}
    </section>
  );
}

/**
 * 危险操作区：不可撤销的动作单独放在详情末尾的红色调卡片里，写明后果；
 * 窄屏按钮占满一行（不和普通操作挤在一起，也不会被误触），宽屏并排。
 */
export function DangerZone({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-lg border border-state-danger/25 bg-(image:--danger-zone-bg) px-3.5 py-3">
      <h3 className="flex items-center gap-1.5 text-sm font-medium text-state-danger">
        <TriangleAlert aria-hidden className="size-3.5" />
        {title}
      </h3>
      {description ? <p className="mt-1 text-xs text-fg-tertiary">{description}</p> : null}
      <div className="mt-3 flex flex-col gap-2 narrow:flex-row narrow:flex-wrap [&>*]:w-full narrow:[&>*]:w-auto">{children}</div>
    </section>
  );
}
