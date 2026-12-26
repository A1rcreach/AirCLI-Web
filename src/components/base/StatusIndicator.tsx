import { clsx } from "clsx";

/** 六态语义状态：色彩 + 动效节奏双维度区分 */
export type StatusState =
  | "online"
  | "offline"
  | "warning"
  | "critical"
  | "joining"
  | "maintenance";

/** 场景定尺：card 主机卡片 / header 详情页头 / kpi 首页在线主机 KPI */
export type StatusSize = "card" | "header" | "kpi";

export interface StatusIndicatorProps {
  readonly state: StatusState;
  readonly size?: StatusSize;
  /** 提供时作为 role="img" 的无障碍名称；缺省视为装饰性（旁边已有文字） */
  readonly label?: string;
  readonly className?: string;
}

/**
 * 一等状态指示原语：分层组合（外层柔光晕 + 脉冲光晕环 + 核心点）。
 * - online：绿色双拍心跳（快拍 → 柔拍 → 停顿）
 * - offline：静止去饱和
 * - warning：琥珀缓慢平稳脉冲
 * - critical：红色急促锐利脉冲
 * - joining：蓝色不定态微光环绕扫动
 * - maintenance：中性虚线环
 * 动效仅 transform / opacity，reduced-motion 下冻结为静态语义色标记。
 */
export function StatusIndicator({
  state,
  size = "card",
  label,
  className,
}: StatusIndicatorProps) {
  return (
    <span
      data-status-indicator={state}
      data-status-size={size}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={clsx("ac-status", className)}
    >
      <span aria-hidden className="ac-status-halo" />
      <span aria-hidden className="ac-status-ring" />
      <span aria-hidden className="ac-status-core" />
    </span>
  );
}
