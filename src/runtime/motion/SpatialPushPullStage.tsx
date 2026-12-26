import { useState, type ReactNode } from "react";
import * as m from "motion/react-m";
import { useMotionReduced } from "../reduced-motion";
import { SPRING_STAGE } from "./springs";

export interface SpatialPushPullStageProps {
  /** 当前激活视图在有序标签序列中的索引（用于判定推拉方向） */
  readonly activeIndex: number;
  /** 当前激活视图的稳定键（切页时触发方向入场） */
  readonly activeKey: string;
  readonly className?: string;
  readonly children: ReactNode;
}

/**
 * 空间推拉过渡容器（Spatial Push-Pull Stage）：
 * 用于服务详情工作台等有序多视图（概览 / 日志 / 指标 / 终端）之间的水平空间连续过渡，
 * 与 TabLinks 的 layoutId 滑动胶囊保持方向同步：
 * - 向右切视图（index 增大）：新视图从右侧推入（dir = +1）；
 * - 向左切视图（index 减小）：新视图从左侧拉回（dir = -1）；
 * - 初帧不归零至 opacity: 0（从 0.90 落位至 1），避免透出底层极光造成单帧闪烁；
 * - 零卸载等待（不阻塞日志 / 指标 / 终端流挂载），仅操作 GPU transform / opacity；
 * - 减弱动效偏好开启时完全静止。
 */
export function SpatialPushPullStage({
  activeIndex,
  activeKey,
  className,
  children,
}: SpatialPushPullStageProps) {
  const reduced = useMotionReduced();
  const [nav, setNav] = useState<{ index: number; dir: -1 | 0 | 1 }>({
    index: activeIndex,
    dir: 0,
  });

  if (activeIndex >= 0 && nav.index !== activeIndex) {
    const nextDir: -1 | 0 | 1 =
      nav.index < 0 ? 0 : activeIndex > nav.index ? 1 : activeIndex < nav.index ? -1 : 0;
    setNav({ index: activeIndex, dir: nextDir });
  }

  const direction = reduced ? 0 : nav.dir;
  const initial =
    reduced || direction === 0
      ? false
      : { opacity: 0.9, x: direction * 18, scale: 0.996 };

  return (
    <m.div
      key={activeKey}
      data-spatial-stage=""
      data-spatial-direction={String(direction)}
      data-spatial-key={activeKey}
      initial={initial}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      transition={reduced ? { duration: 0 } : SPRING_STAGE}
      className={className}
    >
      {children}
    </m.div>
  );
}
