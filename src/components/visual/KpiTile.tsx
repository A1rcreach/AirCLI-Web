import { useId, useMemo, type PointerEvent, type ReactNode } from "react";
import { clsx } from "clsx";
import { HairlineMeter, type HairlineMeterTone } from "./HairlineMeter";
import { MetricIcon } from "./MetricIcon";
import type { MetricIconKind } from "./metric-icon-meta";

export type KpiTileTone = "default" | "accent" | "success" | "warning" | "danger" | "info";
export type KpiTileDensity = "compact" | "comfortable";

export interface KpiTileMeter {
  readonly value?: number;
  readonly tone?: HairlineMeterTone;
  readonly offline?: boolean;
}

export interface KpiTileProps {
  readonly label: ReactNode;
  readonly value: ReactNode;
  /** 主数值旁的柔和单位（如 GB / KB/s / 台） */
  readonly unit?: ReactNode;
  /** 次级副指标（如峰值、配额、变化说明） */
  readonly subtext?: ReactNode;
  /** 语义微图标类型，或自定义节点 */
  readonly icon?: MetricIconKind | ReactNode;
  /** 保留接口兼容：统一以克制单色光学微图标呈现，杜绝彩色方块堆砌 */
  readonly iconTinted?: boolean;
  /** 仅用于微小状态点与异常趋势线提示，主数字一律保持纯净高对比主墨色 */
  readonly tone?: KpiTileTone;
  readonly density?: KpiTileDensity;
  /** 底部可选极细进度条 */
  readonly meter?: KpiTileMeter;
  /** 底部可选微缩平滑趋势波形 */
  readonly sparkline?: readonly number[];
  /** 是否处于当前激活/筛选态 */
  readonly active?: boolean;
  readonly onClick?: () => void;
  readonly className?: string;
}

const SPARK_COLOR_VAR: Readonly<Record<KpiTileTone, string>> = {
  default: "var(--color-accent-text)",
  accent: "var(--color-accent-text)",
  success: "var(--color-accent-text)",
  warning: "var(--color-warning)",
  danger: "var(--color-danger)",
  info: "var(--color-accent-text)",
};

const STATUS_DOT_CLASS: Partial<Readonly<Record<KpiTileTone, string>>> = {
  warning: "bg-state-warning",
  danger: "bg-state-danger",
};

function buildSparkGeometry(points: readonly number[]): {
  line: string;
  area: string;
  lastX: number;
  lastY: number;
} | null {
  if (points.length < 2) return null;
  const w = 160;
  const h = 22;
  const padTop = 3;
  const padBottom = 2;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min;

  const coords = points.map((v, i) => {
    const x = (i / (points.length - 1)) * w;
    const norm = span > 0.0001 ? (v - min) / span : 0.5;
    const y = h - padBottom - norm * (h - padTop - padBottom);
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
  });

  const first = coords[0];
  const last = coords[coords.length - 1];
  if (!first || !last) return null;

  let line = `M${first.x} ${first.y}`;
  for (let i = 1; i < coords.length; i += 1) {
    const prev = coords[i - 1];
    const curr = coords[i];
    if (!prev || !curr) continue;
    const cx = Math.round(((prev.x + curr.x) / 2) * 10) / 10;
    line += ` Q${cx} ${prev.y}, ${curr.x} ${curr.y}`;
  }
  const area = `${line} L${last.x} ${h} L0 ${h} Z`;
  return { line, area, lastX: last.x, lastY: last.y };
}

/**
 * 旗舰克制光学仪表 KPI 磁贴原语：
 * - 纯净表面 + 顶部 1px 镜面发丝高光 + 极轻指针跟随柔光（零脏色角部晕染）；
 * - 左置克制标签（异常态配 6px 微状态点）+ 右置单色微图标；
 * - 所有主数字统一采用高对比纯净主墨色（text-fg），次级单位与副指标柔和退后；
 * - 紧凑黄金比例，底部承接 2.5px 极细比例条或平滑微缩面积趋势线。
 */
export function KpiTile({
  label,
  value,
  unit,
  subtext,
  icon,
  tone = "default",
  density = "compact",
  meter,
  sparkline,
  active = false,
  onClick,
  className,
}: KpiTileProps) {
  const rawUid = useId();
  const uid = useMemo(() => `kpi-${rawUid.replace(/[^a-zA-Z0-9]/g, "")}`, [rawUid]);
  const spark = useMemo(() => (sparkline ? buildSparkGeometry(sparkline) : null), [sparkline]);
  const sparkColor = SPARK_COLOR_VAR[tone];
  const statusDotClass = STATUS_DOT_CLASS[tone];

  const handlePointerMove = (e: PointerEvent<HTMLElement>) => {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
    el.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
  };

  const iconNode =
    typeof icon === "string" ? (
      <MetricIcon
        kind={icon as MetricIconKind}
        tinted={false}
        size="sm"
        toneClass="text-fg-tertiary transition-colors duration-fast group-hover:text-fg-secondary"
      />
    ) : (
      icon ?? null
    );

  const paddingClass = density === "comfortable" ? "px-4 py-3.5" : "px-3.5 py-2.5";
  const valueClass = density === "comfortable" ? "text-2xl" : "text-[22px]";

  const surfaceClass = clsx(
    "group relative flex w-full min-w-0 flex-col justify-between gap-2 overflow-hidden rounded-(--card-radius) border bg-(--card-bg) bg-(image:--card-sheen) text-left shadow-(--card-shadow) backdrop-blur-(--surface-blur) transition-[border-color,transform,box-shadow] duration-fast ease-out",
    paddingClass,
    active
      ? "border-accent/55 ring-1 ring-accent/20"
      : "border-(--card-border) hover:border-(--card-border-hover) hover:shadow-(--card-shadow-hover)",
    onClick &&
      "cursor-pointer hover:-translate-y-0.5 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
    className,
  );

  const body = (
    <>
      <span aria-hidden className="ac-kpi-specular" />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 z-0 opacity-0 transition-opacity duration-normal group-hover:opacity-100"
        style={{
          background:
            "radial-gradient(200px circle at var(--spot-x, 50%) var(--spot-y, 50%), var(--spotlight-subtle), transparent 72%)",
        }}
      />

      <div className="relative z-1 flex items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-fg-secondary">
          {statusDotClass ? (
            <span aria-hidden className={clsx("size-1.5 shrink-0 rounded-full", statusDotClass)} />
          ) : null}
          <span className="truncate">{label}</span>
        </span>
        {iconNode ? <span className="shrink-0">{iconNode}</span> : null}
      </div>

      <div className="relative z-1 flex min-w-0 items-baseline justify-between gap-2">
        <div className="flex min-w-0 items-baseline gap-1">
          <span
            className={clsx(
              "truncate font-display font-semibold tracking-tight tabular-nums leading-none text-fg",
              valueClass,
            )}
          >
            {value}
          </span>
          {unit ? (
            <span className="shrink-0 text-xs font-normal text-fg-tertiary">{unit}</span>
          ) : null}
        </div>
        {subtext ? (
          <span className="truncate text-2xs tabular-nums text-fg-tertiary">{subtext}</span>
        ) : null}
      </div>

      {spark ? (
        <div aria-hidden className="relative z-1 -mx-0.5 -mb-0.5 h-5 w-[calc(100%+0.25rem)] overflow-hidden">
          <svg
            viewBox="0 0 160 22"
            preserveAspectRatio="none"
            className="block h-full w-full"
          >
            <defs>
              <linearGradient id={`${uid}-fill`} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={sparkColor} stopOpacity="0.14" />
                <stop offset="100%" stopColor={sparkColor} stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={spark.area} fill={`url(#${uid}-fill)`} />
            <path
              d={spark.line}
              fill="none"
              stroke={sparkColor}
              strokeWidth="1.35"
              strokeOpacity="0.82"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            <circle
              cx={spark.lastX}
              cy={spark.lastY}
              r="2"
              fill={sparkColor}
              className="animate-telemetry-pulse"
              style={{ transformBox: "fill-box", transformOrigin: "center" }}
            />
          </svg>
        </div>
      ) : meter ? (
        <HairlineMeter
          value={meter.value}
          tone={meter.tone ?? "accent"}
          offline={meter.offline}
          size="xs"
          glow
          className="relative z-1"
        />
      ) : null}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        data-surface="panel"
        data-kpi-tone={tone}
        aria-pressed={active || undefined}
        onClick={onClick}
        onPointerMove={handlePointerMove}
        className={surfaceClass}
      >
        {body}
      </button>
    );
  }

  return (
    <div
      data-surface="panel"
      data-kpi-tone={tone}
      onPointerMove={handlePointerMove}
      className={surfaceClass}
    >
      {body}
    </div>
  );
}
