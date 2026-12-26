import { clsx } from "clsx";

export interface SkeletonProps {
  className?: string;
  /** 仅在整块占位需要向屏幕阅读器播报状态时传入；子块保持 aria-hidden */
  label?: string;
  /** 显式减弱动效覆盖（默认跟随系统 prefers-reduced-motion 与 [data-motion="reduce"]） */
  reduced?: boolean;
}

/**
 * 布局感知骨架块（Skeleton）：
 * GPU transform/opacity 方向微光扫动，全部颜色由主题令牌驱动；
 * 减弱动效或降档时保持静态微光基底，确保五套主题下冷静克制、零 CLS 跳动。
 */
export function Skeleton({ className, label, reduced = false }: SkeletonProps) {
  return (
    <div
      role={label ? "status" : undefined}
      aria-live={label ? "polite" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-loading-primitive="skeleton"
      data-state={reduced ? "reduced" : "active"}
      className={clsx("ac-skeleton rounded-md", className)}
    />
  );
}

export interface HostCardSkeletonProps {
  reduced?: boolean;
  className?: string;
}

/** 主机卡片 1:1 几何骨架：匹配 HostCard（卡头 + 身份徽章行 + 2×2 极细进度条 + 网络/负载底栏） */
export function HostCardSkeleton({ reduced = false, className }: HostCardSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      data-loading-primitive="skeleton"
      data-skeleton-variant="host-card"
      data-state={reduced ? "reduced" : "active"}
      className={clsx(
        "ac-host-card material-rim flex h-full flex-col justify-between gap-3 border-transparent p-4",
        className,
      )}
    >
      {/* ① 卡头：状态圆点 + 主机名 + 收藏按钮 */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Skeleton reduced={reduced} className="size-2.5 shrink-0 rounded-full" />
          <Skeleton reduced={reduced} className="h-4 w-32" />
        </div>
        <Skeleton reduced={reduced} className="size-6 shrink-0 rounded-md" />
      </div>

      {/* ② 身份行：OS + 地区 + 运行时长胶囊 */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Skeleton reduced={reduced} className="h-5 w-20 rounded-full" />
          <Skeleton reduced={reduced} className="h-5 w-16 rounded-full" />
        </div>
        <Skeleton reduced={reduced} className="h-5 w-14 rounded-full" />
      </div>

      {/* ③ 2×2 微型资源进度条（CPU / 内存 / 磁盘 / Swap） */}
      <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 py-0.5">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <Skeleton reduced={reduced} className="h-3 w-9" />
              <Skeleton reduced={reduced} className="h-3 w-11" />
            </div>
            <Skeleton reduced={reduced} className="h-[2.5px] w-full rounded-full" />
          </div>
        ))}
      </div>

      {/* ④ 底栏：网络速率胶囊 + 负载 */}
      <div className="flex items-center justify-between gap-2 border-t border-line-subtle/50 pt-2.5">
        <div className="flex items-center gap-2">
          <Skeleton reduced={reduced} className="h-4 w-16 rounded-full" />
          <Skeleton reduced={reduced} className="h-4 w-16 rounded-full" />
        </div>
        <Skeleton reduced={reduced} className="h-4 w-12" />
      </div>
    </div>
  );
}

export interface HostGridSkeletonProps {
  count?: number;
  label?: string;
  reduced?: boolean;
  className?: string;
}

/** 首页主机态势墙 1:1 网格骨架 */
export function HostGridSkeleton({ count = 6, label, reduced = false, className }: HostGridSkeletonProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label ?? "Loading"}
      data-loading-primitive="skeleton"
      data-skeleton-variant="host-grid"
      data-state={reduced ? "reduced" : "active"}
      className={clsx(
        "grid grid-cols-1 gap-4 narrow:[grid-template-columns:repeat(auto-fill,minmax(300px,1fr))]",
        className,
      )}
    >
      {Array.from({ length: count }, (_, i) => (
        <HostCardSkeleton key={i} reduced={reduced} />
      ))}
    </div>
  );
}

export interface KpiTileSkeletonProps {
  density?: "compact" | "comfortable";
  reduced?: boolean;
  className?: string;
}

/** KPI 瓷砖 1:1 几何骨架：匹配 KpiTile 紧凑黄金比例与 2.5px 底条 */
export function KpiTileSkeleton({ density = "compact", reduced = false, className }: KpiTileSkeletonProps) {
  const paddingClass = density === "comfortable" ? "px-4 py-3.5" : "px-3.5 py-2.5";
  return (
    <div
      aria-hidden="true"
      data-loading-primitive="skeleton"
      data-skeleton-variant="kpi-tile"
      data-state={reduced ? "reduced" : "active"}
      className={clsx(
        "material-rim flex w-full min-w-0 flex-col justify-between gap-2 overflow-hidden rounded-(--card-radius) border border-transparent bg-(--card-bg) shadow-(--card-shadow)",
        paddingClass,
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <Skeleton reduced={reduced} className="h-3.5 w-20" />
        <Skeleton reduced={reduced} className="size-4 rounded" />
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <Skeleton reduced={reduced} className={density === "comfortable" ? "h-7 w-20" : "h-6 w-16"} />
        <Skeleton reduced={reduced} className="h-3 w-14" />
      </div>
      <Skeleton reduced={reduced} className="h-[2.5px] w-full rounded-full" />
    </div>
  );
}

export interface KpiGridSkeletonProps {
  count?: number;
  columns?: 2 | 3 | 4;
  density?: "compact" | "comfortable";
  label?: string;
  reduced?: boolean;
  className?: string;
}

const KPI_GRID_COLS: Record<NonNullable<KpiGridSkeletonProps["columns"]>, string> = {
  2: "grid-cols-1 narrow:grid-cols-2",
  3: "grid-cols-2 narrow:grid-cols-3",
  4: "grid-cols-2 compact:grid-cols-4",
};

/** KPI 瓷砖组 1:1 网格骨架 */
export function KpiGridSkeleton({
  count = 4,
  columns = 4,
  density = "compact",
  label,
  reduced = false,
  className,
}: KpiGridSkeletonProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label ?? "Loading"}
      data-loading-primitive="skeleton"
      data-skeleton-variant="kpi-grid"
      data-state={reduced ? "reduced" : "active"}
      className={clsx("grid gap-2.5", KPI_GRID_COLS[columns], className)}
    >
      {Array.from({ length: count }, (_, i) => (
        <KpiTileSkeleton key={i} density={density} reduced={reduced} />
      ))}
    </div>
  );
}

export interface TelemetryChartSkeletonProps {
  height?: number;
  reduced?: boolean;
  className?: string;
}

/** 单张遥测曲线卡 1:1 几何骨架：匹配 TelemetryChartGroup 内 ChartCard + EChartBox(height=210) */
export function TelemetryChartSkeleton({ height = 210, reduced = false, className }: TelemetryChartSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      data-loading-primitive="skeleton"
      data-skeleton-variant="telemetry-chart"
      data-state={reduced ? "reduced" : "active"}
      className={clsx(
        "material-rim rounded-xl border border-transparent bg-inset/35 p-4",
        className,
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Skeleton reduced={reduced} className="size-6 rounded-lg" />
          <Skeleton reduced={reduced} className="h-3.5 w-20" />
        </div>
        <Skeleton reduced={reduced} className="h-3.5 w-24" />
      </div>
      <div
        style={{ height }}
        className="relative flex flex-col justify-between overflow-hidden rounded-lg bg-inset/45 px-3 py-4"
      >
        <div className="h-px w-full bg-line-subtle/40" />
        <div className="h-px w-full bg-line-subtle/35" />
        <div className="h-px w-full bg-line-subtle/35" />
        <Skeleton reduced={reduced} className="absolute inset-x-3 bottom-6 h-20 rounded-md opacity-60" />
        <div className="h-px w-full bg-line-subtle/45" />
      </div>
    </div>
  );
}

export interface TelemetryChartGroupSkeletonProps {
  count?: number;
  height?: number;
  label?: string;
  reduced?: boolean;
  className?: string;
}

/** 四联遥测曲线面板 1:1 几何骨架（CPU / 内存 / 网络 / 磁盘） */
export function TelemetryChartGroupSkeleton({
  count = 4,
  height = 210,
  label,
  reduced = false,
  className,
}: TelemetryChartGroupSkeletonProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label ?? "Loading"}
      data-loading-primitive="skeleton"
      data-skeleton-variant="telemetry-chart-group"
      data-state={reduced ? "reduced" : "active"}
      className={clsx("grid grid-cols-1 gap-4 compact:grid-cols-2", className)}
    >
      {Array.from({ length: count }, (_, i) => (
        <TelemetryChartSkeleton key={i} height={height} reduced={reduced} />
      ))}
    </div>
  );
}

export interface ServiceCardGridSkeletonProps {
  count?: number;
  label?: string;
  reduced?: boolean;
  className?: string;
}

/** 服务卡片网格 1:1 几何骨架：匹配 ServicesPage 1/2/3 列卡片布局 */
export function ServiceCardGridSkeleton({ count = 6, label, reduced = false, className }: ServiceCardGridSkeletonProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label ?? "Loading"}
      data-loading-primitive="skeleton"
      data-skeleton-variant="service-grid"
      data-state={reduced ? "reduced" : "active"}
      className={clsx("grid grid-cols-1 gap-3 narrow:grid-cols-2 wide:grid-cols-3", className)}
    >
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          aria-hidden="true"
          className="material-rim flex flex-col justify-between gap-3 rounded-(--card-radius) border border-transparent bg-(--card-bg) p-4 shadow-(--card-shadow)"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Skeleton reduced={reduced} className="h-4 w-32" />
              <Skeleton reduced={reduced} className="h-3 w-20" />
            </div>
            <Skeleton reduced={reduced} className="h-5 w-14 rounded-full" />
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-line-subtle/45 pt-2.5">
            <Skeleton reduced={reduced} className="h-3 w-24" />
            <Skeleton reduced={reduced} className="h-3 w-16" />
          </div>
        </div>
      ))}
    </div>
  );
}

export interface ListSkeletonProps {
  rows?: number;
  label?: string;
  reduced?: boolean;
  className?: string;
}

/** 发丝分隔列表行 1:1 几何骨架 */
export function ListSkeleton({ rows = 5, label, reduced = false, className }: ListSkeletonProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label ?? "Loading"}
      data-loading-primitive="skeleton"
      data-skeleton-variant="list"
      data-state={reduced ? "reduced" : "active"}
      className={clsx(
        "material-rim divide-y divide-line-subtle/50 overflow-hidden rounded-(--card-radius) border border-transparent bg-(--card-bg) shadow-(--card-shadow)",
        className,
      )}
    >
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} aria-hidden="true" className="flex items-center justify-between gap-4 px-4 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Skeleton reduced={reduced} className="size-7 shrink-0 rounded-lg" />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Skeleton reduced={reduced} className={clsx("h-3.5", i % 2 === 0 ? "w-40" : "w-32")} />
              <Skeleton reduced={reduced} className={clsx("h-3", i % 2 === 0 ? "w-56" : "w-44")} />
            </div>
          </div>
          <Skeleton reduced={reduced} className="h-5 w-16 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export interface TableSkeletonProps {
  rows?: number;
  columns?: number;
  label?: string;
  reduced?: boolean;
  className?: string;
}

const COL_WIDTHS = ["w-28", "w-36", "w-24", "w-20", "w-32", "w-16"] as const;

/** 数据表 1:1 几何骨架：匹配 DataTable 表头 + 发丝分隔数据行，零高度跳动 */
export function TableSkeleton({
  rows = 6,
  columns = 5,
  label,
  reduced = false,
  className,
}: TableSkeletonProps) {
  const safeCols = Math.max(2, Math.min(6, columns));
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label ?? "Loading"}
      data-loading-primitive="skeleton"
      data-skeleton-variant="table"
      data-state={reduced ? "reduced" : "active"}
      className={clsx(
        "material-rim overflow-hidden rounded-(--card-radius) border border-transparent bg-(--card-bg) shadow-(--card-shadow)",
        className,
      )}
    >
      {/* 表头行 */}
      <div
        aria-hidden="true"
        className="flex items-center gap-4 border-b border-line-subtle/60 bg-inset/40 px-4 py-2.5"
      >
        {Array.from({ length: safeCols }, (_, c) => (
          <div key={c} className={c === 0 ? "flex-1" : "shrink-0"}>
            <Skeleton reduced={reduced} className={clsx("h-3", COL_WIDTHS[c % COL_WIDTHS.length])} />
          </div>
        ))}
      </div>

      {/* 数据行 */}
      <div aria-hidden="true" className="divide-y divide-line-subtle/45">
        {Array.from({ length: rows }, (_, r) => (
          <div key={r} className="flex items-center gap-4 px-4 py-3">
            {Array.from({ length: safeCols }, (_, c) => (
              <div key={c} className={c === 0 ? "flex-1" : "shrink-0"}>
                <Skeleton
                  reduced={reduced}
                  className={clsx("h-3.5", COL_WIDTHS[(c + r) % COL_WIDTHS.length])}
                />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
