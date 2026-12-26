import { useEffect, type ReactNode } from "react";
import * as m from "motion/react-m";
import { SPRING_STAGE } from "./springs";
import { useMotionReduced } from "../reduced-motion";
import { clearStageDirection } from "../../primitive/stage-direction";
import { useStageDirection } from "../stage-direction";

/**
 * 页面主舞台切入容器：
 * - 常规切页：弹簧物理驱动的轻微上浮 + 柔润亮度落位（不归零至 opacity: 0，避免切页首帧露出底层强极光闪屏）；
 * - 单机顶栏 ‹ / › 切主机：沿切换方向做克制的水平空间连续微移；
 * - 减弱动态偏好开启时完全静止。
 */
export function StageView({ viewKey, className, children }: { viewKey?: string; className?: string; children: ReactNode }) {
  const reduced = useMotionReduced();
  const dir = useStageDirection();

  useEffect(() => {
    clearStageDirection();
  }, [viewKey]);

  const initial = reduced
    ? false
    : dir !== 0
      ? { opacity: 0.88, x: dir * 14 }
      : { opacity: 0.92, y: 5 };

  return (
    <m.div
      key={viewKey}
      initial={initial}
      animate={{ opacity: 1, x: 0, y: 0 }}
      transition={SPRING_STAGE}
      className={className}
    >
      {children}
    </m.div>
  );
}
