import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowRight, Check, ChevronRight, Copy } from "lucide-react";
import { clsx } from "clsx";

export type SystemRecoveryTone = "warning" | "danger";

export interface SystemRecoveryDialogProps {
  readonly tone: SystemRecoveryTone;
  /** page：应用尚未起来时的整页舞台；scrim：应用仍在但被阻断时盖在其上的光学遮罩 */
  readonly presentation: "page" | "scrim";
  /** 品牌锁定组合插槽：由宿主注入品牌目录的 BrandLockup，基础层不依赖品牌目录、不持有任何品牌图形 */
  readonly brand?: ReactNode;
  /** 状态徽章内容（小图标 + 状态标签），外层徽章外观由本原语统一提供 */
  readonly badge?: ReactNode;
  readonly title: ReactNode;
  /** 一段精简说明 */
  readonly description: ReactNode;
  /** 结构化信息区插槽（契约铭牌、错误详情等） */
  readonly meta?: ReactNode;
  /** 主行动区插槽；调用方用 Button 组装，本原语负责通栏排布 */
  readonly actions: ReactNode;
  /** 次级详情插槽：折叠摘要 + 内容，默认收起，不抢主视觉 */
  readonly details?: { readonly summary: ReactNode; readonly children: ReactNode };
}

/**
 * 系统级阻断 / 恢复弹层原语：契约不一致、连不上控制服务等「页面无法继续」的场景共用的品牌级仪式弹层。
 * 纯结构与光学材质载体：光学玻璃浮层（material-overlay 丝边）+ 顶部品牌折射棱线与柔和极光氛围，
 * 内容全部经组合插槽注入（brand / badge / title / description / meta / actions / details），零业务依赖。
 * 外层负责居中定位，内层卡片负责入场动效，两者不争抢 transform。
 * 阻断态不可关闭：焦点落在弹层本体，Tab 在弹层内循环。
 */
export function SystemRecoveryDialog({ tone, presentation, brand, badge, title, description, meta, actions, details }: SystemRecoveryDialogProps) {
  const id = useId();
  const titleId = id + "-title";
  const descId = id + "-desc";
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);

  const trapTab = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Tab" || !ref.current) return;
    const focusable = Array.from(ref.current.querySelectorAll<HTMLElement>('button:not([disabled]), summary, a[href], [tabindex]:not([tabindex="-1"])'));
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === ref.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      data-surface={presentation === "scrim" ? "scrim" : undefined}
      className={clsx(
        "grid place-items-center p-4 narrow:p-6",
        presentation === "scrim"
          ? "material-scrim fixed inset-0 z-(--z-toast) animate-overlay-in"
          : "material-glow material-noise relative h-dvh overflow-hidden bg-page text-fg",
      )}
    >
      <section
        ref={ref}
        tabIndex={-1}
        onKeyDown={trapTab}
        data-surface="overlay"
        data-tone={tone}
        className="material-overlay hairline-top relative isolate w-full max-w-md animate-pop-in overflow-hidden rounded-2xl border-transparent px-6 pt-7 pb-5 text-center outline-none narrow:px-8 narrow:pt-8 narrow:pb-6"
      >
        <span aria-hidden className="ac-recovery-brand-aura" />
        {brand ? <div className="relative flex items-center justify-center gap-2.5">{brand}</div> : null}
        {badge ? (
          <p
            className={clsx(
              "relative inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-2xs font-medium tracking-wide shadow-highlight [&_svg]:size-3",
              brand ? "mt-5" : undefined,
              tone === "warning" ? "bg-state-warning-soft text-state-warning" : "bg-state-danger-soft text-state-danger",
            )}
          >
            {badge}
          </p>
        ) : null}
        <h1 id={titleId} className="type-headline relative mt-3 text-fg">
          {title}
        </h1>
        <div id={descId} className="relative mx-auto mt-2.5 max-w-sm text-sm leading-6 text-balance text-fg-secondary">
          {description}
        </div>
        {meta ? <div className="relative mt-5 text-left">{meta}</div> : null}
        <div className="relative mt-5 flex flex-col gap-2 [&>*]:w-full">{actions}</div>
        {details ? (
          <details className="group/recovery relative mt-3">
            <summary className="mx-auto flex w-fit cursor-pointer list-none items-center gap-1 rounded-sm px-1.5 py-1 text-xs text-fg-tertiary transition-colors duration-fast hover:text-fg-secondary [&::-webkit-details-marker]:hidden">
              <ChevronRight aria-hidden className="size-3.5 transition-transform duration-normal ease-spring group-open/recovery:rotate-90" />
              {details.summary}
            </summary>
            <div className="mt-1.5 animate-disclosure-in text-left text-xs leading-5 text-fg-tertiary">{details.children}</div>
          </details>
        ) : null}
      </section>
    </div>
  );
}

export interface SystemRecoveryCompareItem {
  readonly label: string;
  /** 完整值（复制与悬停提示用） */
  readonly value: string | null;
  /** 展示用的缩短值；缺省展示完整值 */
  readonly display?: string;
  readonly copyLabel?: string;
  readonly copiedLabel?: string;
}

/**
 * 契约铭牌：左右两枚等宽指纹，中间以方向箭头标明「当前网页 → 控制服务」的同步方向；每侧可一键复制完整值。
 */
export function SystemRecoveryCompare({ left, right, missing = "—" }: { left: SystemRecoveryCompareItem; right: SystemRecoveryCompareItem; missing?: string }) {
  return (
    <div className="hairline-top relative grid grid-cols-[1fr_auto_1fr] items-stretch overflow-hidden rounded-xl bg-inset shadow-well">
      <CompareCell item={left} missing={missing} />
      <div aria-hidden className="flex items-center">
        <span className="grid size-6 place-items-center rounded-full text-fg-secondary shadow-[0_0_0_1px_var(--color-border-subtle)]">
          <ArrowRight className="size-3" strokeWidth={1.75} />
        </span>
      </div>
      <CompareCell item={right} missing={missing} align="end" />
    </div>
  );
}

function CompareCell({
  item,
  missing,
  align = "start",
}: {
  item: SystemRecoveryCompareItem;
  missing: string;
  align?: "start" | "end";
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    if (!item.value) return;
    try {
      await navigator.clipboard.writeText(item.value);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      // 剪贴板不可用（非安全上下文等）：静默，值仍可手动选中复制
    }
  };
  const canCopy = Boolean(item.value && item.copyLabel);
  const end = align === "end";
  return (
    <div className={clsx("flex min-w-0 flex-col gap-1.5 px-4 py-3.5", end && "items-end text-right")}>
      <div className={clsx("flex items-center gap-1", end && "flex-row-reverse")}>
        <span className="truncate text-2xs tracking-wide text-fg-tertiary">{item.label}</span>
        {canCopy ? (
          <button
            type="button"
            onClick={copy}
            aria-label={(copied ? (item.copiedLabel ?? item.copyLabel) : item.copyLabel) + " · " + item.label}
            className="-my-1 grid size-5 shrink-0 place-items-center rounded-sm text-fg-tertiary transition-colors duration-fast hover:bg-hover hover:text-fg"
          >
            {copied ? <Check aria-hidden className="size-3 text-state-success" /> : <Copy aria-hidden className="size-3" />}
          </button>
        ) : null}
      </div>
      <code
        title={item.value ?? undefined}
        className={clsx("max-w-full truncate font-mono text-xs tracking-tight", item.value ? "text-fg" : "text-fg-tertiary")}
      >
        {item.value ? (item.display ?? item.value) : missing}
      </code>
      <span className="sr-only" aria-live="polite">
        {copied ? item.copiedLabel : null}
      </span>
    </div>
  );
}

/** 单段等宽详情（如连不上时的错误原因） */
export function SystemRecoveryDetail({ children }: { children: ReactNode }) {
  return <p className="break-words rounded-xl bg-inset px-4 py-3 text-left font-mono text-xs leading-5 text-fg-secondary shadow-well">{children}</p>;
}
