import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, ChevronRight, ChevronUp, Copy } from "lucide-react";
import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";
import { Drawer } from "../../components/base/Drawer";
import type { DrawerSize } from "../../components/base/overlay-styles";
import { Kbd } from "../../components/base/Kbd";

export interface QueueStepperProps {
  /** 当前条目在队列中的 0-based 序号；找不到时传 -1 */
  index: number;
  total: number;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
}

/** 队列详情抽屉：纯浮层叠加绝不挤压主表，内置上一条/下一条计数器与克制的快捷键提示条。 */
export function QueueDrawer({
  open,
  onOpenChange,
  title,
  eyebrow,
  badge,
  stepper,
  size = "lg",
  footerActions,
  extraHint,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  eyebrow?: ReactNode;
  badge?: ReactNode;
  stepper?: QueueStepperProps;
  size?: DrawerSize;
  footerActions?: ReactNode;
  extraHint?: ReactNode;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  const hasPosition = stepper && stepper.total > 0 && stepper.index >= 0;

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      side="right"
      narrowSide="bottom"
      mode="non-modal"
      size={size}
      title={
        <span className="inline-flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="min-w-0 break-all">{title}</span>
          {badge}
        </span>
      }
      description={
        eyebrow ? (
          <span className="inline-flex flex-wrap items-center gap-2 font-mono text-2xs tabular-nums text-fg-tertiary">
            {eyebrow}
          </span>
        ) : undefined
      }
      headerAside={
        stepper && stepper.total > 0 ? (
          <div className="inline-flex items-center gap-1 rounded-md border border-line-subtle bg-inset/60 px-1.5 py-0.5">
            {hasPosition ? (
              <span className="px-1 font-mono text-2xs tabular-nums text-fg-tertiary">
                {stepper.index + 1} / {stepper.total}
              </span>
            ) : null}
            <button
              type="button"
              aria-label={t("common.queue.prev")}
              title={t("common.queue.prev") + " (K)"}
              disabled={!stepper.hasPrev}
              onClick={stepper.onPrev}
              className="grid size-6 place-items-center rounded-sm text-fg-secondary outline-none transition-colors duration-fast hover:bg-hover hover:text-fg focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:text-fg-disabled disabled:hover:bg-transparent"
            >
              <ChevronUp aria-hidden className="size-3.5" />
            </button>
            <button
              type="button"
              aria-label={t("common.queue.next")}
              title={t("common.queue.next") + " (J)"}
              disabled={!stepper.hasNext}
              onClick={stepper.onNext}
              className="grid size-6 place-items-center rounded-sm text-fg-secondary outline-none transition-colors duration-fast hover:bg-hover hover:text-fg focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-not-allowed disabled:text-fg-disabled disabled:hover:bg-transparent"
            >
              <ChevronDown aria-hidden className="size-3.5" />
            </button>
          </div>
        ) : undefined
      }
      footer={
        <div className="flex w-full flex-col-reverse gap-2.5 narrow:flex-row narrow:items-center narrow:justify-between">
          <div className="hidden flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-fg-tertiary narrow:flex">
            <span className="inline-flex items-center gap-1">
              <Kbd>J</Kbd>
              <Kbd>K</Kbd>
              <span>{t("common.queue.hintSwitch")}</span>
            </span>
            {extraHint}
            <span className="inline-flex items-center gap-1">
              <Kbd>Esc</Kbd>
              <span>{t("common.queue.hintClose")}</span>
            </span>
          </div>
          {footerActions ? (
            <div className="flex flex-col-reverse gap-2 narrow:flex-row narrow:items-center narrow:justify-end">
              {footerActions}
            </div>
          ) : null}
        </div>
      }
    >
      <div className="flex flex-col gap-5">{children}</div>
    </Drawer>
  );
}

export interface QueueFactItem {
  label: ReactNode;
  value: ReactNode;
  mono?: boolean;
  copyValue?: string;
}

/** 无外框两列关键事实带：靠细发丝线和留白拉开层次，杜绝抽屉内框套框。 */
export function QueueFacts({ items, className }: { items: readonly QueueFactItem[]; className?: string }) {
  return (
    <dl className={clsx("grid grid-cols-2 gap-x-4 gap-y-3 border-b border-line-subtle pb-4 narrow:gap-x-6", className)}>
      {items.map((item, i) => (
        <div key={i} className="flex min-w-0 flex-col gap-1">
          <dt className="type-overline">{item.label}</dt>
          <dd className="flex min-w-0 items-center gap-1.5 text-sm text-fg">
            <span className={clsx("min-w-0 truncate", item.mono && "font-mono text-xs tabular-nums text-fg-secondary")}>
              {item.value}
            </span>
            {item.copyValue ? <CopyInlineButton value={item.copyValue} /> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** 无框语义分区：仅以顶部细分隔线 + 克制图标/眉标区隔，让内容呼吸。 */
export function QueueSection({
  title,
  icon,
  aside,
  borderTop = true,
  children,
}: {
  title: ReactNode;
  icon?: ReactNode;
  aside?: ReactNode;
  borderTop?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={clsx("flex flex-col gap-2.5", borderTop && "border-t border-line-subtle pt-4")}>
      <header className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 type-overline text-fg-secondary">
          {icon ? <span className="[&>svg]:size-3.5 text-fg-tertiary">{icon}</span> : null}
          <span>{title}</span>
        </h3>
        {aside ? <div className="shrink-0">{aside}</div> : null}
      </header>
      {children}
    </section>
  );
}

export interface QueueFieldItem {
  label: ReactNode;
  value: ReactNode;
  mono?: boolean;
  copyValue?: string;
}

/** 清爽键值明细网格：空值自动省略，长文本优雅折行，等宽字段自动 tabular-nums。 */
export function QueueFieldList({ items }: { items: readonly QueueFieldItem[] }) {
  const shown = items.filter((item) => item.value !== null && item.value !== undefined && item.value !== "");
  if (shown.length === 0) return null;
  return (
    <dl className="grid grid-cols-[minmax(6.5rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
      {shown.map((item, i) => (
        <div key={i} className="contents">
          <dt className="text-xs text-fg-tertiary">{item.label}</dt>
          <dd className="flex min-w-0 items-start gap-1.5 text-fg-secondary">
            <span className={clsx("min-w-0 break-words", item.mono && "font-mono text-xs leading-5 tabular-nums")}>
              {item.value}
            </span>
            {item.copyValue ? <CopyInlineButton value={item.copyValue} /> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** 安静的原始载荷代码块：低对比底面、一键复制与折叠开关，不喧宾夺主。 */
export function QueueCodeBlock({
  label,
  code,
  note,
  defaultOpen = true,
}: {
  label?: ReactNode;
  code: string;
  note?: ReactNode;
  defaultOpen?: boolean;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="flex flex-col gap-2">
      {note ? <p className="text-xs leading-relaxed text-fg-tertiary">{note}</p> : null}
      <div className="overflow-hidden rounded-lg bg-inset/75">
        <div className="flex items-center justify-between gap-2 border-b border-line-subtle/60 px-3 py-1.5">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="inline-flex items-center gap-1 text-2xs font-medium text-fg-tertiary transition-colors hover:text-fg"
          >
            {open ? <ChevronDown aria-hidden className="size-3.5" /> : <ChevronRight aria-hidden className="size-3.5" />}
            <span>{label ?? (open ? t("common.queue.collapse") : t("common.queue.expand"))}</span>
          </button>
          <CopyInlineButton value={code} withLabel />
        </div>
        {open ? (
          <pre className="max-h-56 overflow-auto px-3.5 py-3 font-mono text-xs leading-relaxed text-fg-secondary">
            {code}
          </pre>
        ) : null}
      </div>
    </div>
  );
}

/** 内联复制按钮：1.5 秒已复制对勾反馈。 */
export function CopyInlineButton({ value, withLabel = false }: { value: string; withLabel?: boolean }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const copy = useCallback(() => {
    if (!value) return;
    void navigator.clipboard?.writeText(value);
    setCopied(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 1500);
  }, [value]);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        copy();
      }}
      aria-label={copied ? t("common.copied") : t("common.copy")}
      className={clsx(
        "inline-flex shrink-0 items-center gap-1 rounded-sm px-1.5 py-0.5 text-2xs transition-colors duration-fast hover:bg-hover",
        copied ? "text-state-success" : "text-fg-tertiary hover:text-fg",
      )}
    >
      {copied ? <Check aria-hidden className="size-3" /> : <Copy aria-hidden className="size-3" />}
      {withLabel ? <span>{copied ? t("common.copied") : t("common.copy")}</span> : null}
    </button>
  );
}

/** 队列列表页顶/底极克制快捷键提示（仅桌面端显示，触屏隐藏）。 */
export function QueueKeyHintBar({ extra }: { extra?: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="hidden items-center gap-3 text-2xs text-fg-tertiary narrow:flex">
      <span className="inline-flex items-center gap-1">
        <Kbd>J</Kbd>
        <Kbd>K</Kbd>
        <span>{t("common.queue.hintSwitch")}</span>
      </span>
      <span className="inline-flex items-center gap-1">
        <Kbd>↵</Kbd>
        <span>{t("common.queue.hintOpen")}</span>
      </span>
      {extra}
    </div>
  );
}
