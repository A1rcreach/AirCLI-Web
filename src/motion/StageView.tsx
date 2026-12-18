import type { ReactNode } from "react";
import * as m from "motion/react-m";
import { EASE_CRAFT } from "./springs";

/** 页面主舞台切入容器：轻微上浮 + 透明度渐显，克制而不拖沓 */
export function StageView({ viewKey, className, children }: { viewKey?: string; className?: string; children: ReactNode }) {
  return (
    <m.div
      key={viewKey}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: EASE_CRAFT }}
      className={className}
    >
      {children}
    </m.div>
  );
}
