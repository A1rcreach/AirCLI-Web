import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../../components/base/Button";

export interface CursorPagerProps {
  /** 当前页序号（从 1 开始） */
  readonly page: number;
  /** 本页条目数 */
  readonly itemCount: number;
  readonly hasPrev: boolean;
  readonly hasNext: boolean;
  readonly loading?: boolean;
  readonly onPrev: () => void;
  readonly onNext: () => void;
  readonly onReset?: () => void;
}

/**
 * 轻量独立游标分页条：直接搭配既有 DataTable<T> 使用，透传不透明 cursor / next_cursor，
 * 不包装 DataTable，保持表格与分页正交组合。
 */
export function CursorPager({
  page,
  itemCount,
  hasPrev,
  hasNext,
  loading = false,
  onPrev,
  onNext,
  onReset,
}: CursorPagerProps) {
  const { t } = useI18n();
  return (
    <nav
      aria-label={t("pager.ariaLabel")}
      className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3 text-xs text-fg-secondary"
    >
      <span className="font-mono text-fg-tertiary">
        {t("pager.summary", { page, count: itemCount })}
      </span>
      <div className="flex items-center gap-1.5">
        {page > 1 && onReset ? (
          <Button type="button" variant="ghost" size="sm" disabled={loading} onClick={onReset}>
            <RotateCcw aria-hidden className="size-3.5" />
            {t("pager.first")}
          </Button>
        ) : null}
        <Button type="button" variant="ghost" size="sm" disabled={!hasPrev || loading} onClick={onPrev}>
          <ChevronLeft aria-hidden className="size-3.5" />
          {t("pager.prev")}
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={!hasNext || loading} onClick={onNext}>
          {t("pager.next")}
          <ChevronRight aria-hidden className="size-3.5" />
        </Button>
      </div>
    </nav>
  );
}
