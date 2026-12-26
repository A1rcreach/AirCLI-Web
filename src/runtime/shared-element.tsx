import type { CSSProperties, ReactNode } from "react";
import { LayoutGroup } from "motion/react";
import * as m from "motion/react-m";
import { clsx } from "clsx";
import { SPRING_STAGE } from "./motion";
import { useMotionReduced } from "./reduced-motion";

/**
 * 共享元素无缝变形（待办第 5 条）：
 * 列表 → 详情（以及返回）时，同一对象的容器、身份文字与状态球通过相同 layoutId 在两处几何之间
 * 以舞台弹簧平滑变形衔接，而不是整页硬切。
 * - SharedLayoutGroup 必须挂在列表与详情共同的父级（跨路由不卸载的布局路由）上，layoutId 才能跨页配对；
 * - 减弱动态效果（系统或 ui.motion=reduce）时不挂 layoutId，直接切换；
 * - 形变由 motion 以 transform 投影完成，不触发布局重排。
 */

export function SharedLayoutGroup({ id, children }: { id: string; children: ReactNode }) {
  return <LayoutGroup id={id}>{children}</LayoutGroup>;
}

interface SharedBoxProps {
  id: string;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  "aria-hidden"?: boolean | "true" | "false";
}

/**
 * 共享容器：卡片表面 ↔ 详情页头表面。容器本身随几何缩放，内部内容用 SharedContent 反向校正，避免文字被拉伸。
 */
export function SharedSurface({ id, className, style, children, ...rest }: SharedBoxProps) {
  const reduced = useMotionReduced();
  if (reduced) {
    return (
      <div className={className} style={style} data-shared-motion="off" {...rest}>
        {children}
      </div>
    );
  }
  return (
    <m.div layoutId={id} transition={SPRING_STAGE} className={clsx("relative", className)} style={style} data-shared-motion="on" {...rest}>
      {children}
    </m.div>
  );
}

/** 共享容器内部的内容层：抵消父容器形变带来的拉伸 */
export function SharedContent({ className, children }: { className?: string; children: ReactNode }) {
  const reduced = useMotionReduced();
  if (reduced) return <div className={className}>{children}</div>;
  return (
    <m.div layout="position" className={className}>
      {children}
    </m.div>
  );
}

interface SharedPieceProps {
  id: string;
  className?: string;
  children: ReactNode;
  as?: "span" | "div";
}

/** 共享身份片段（名称、状态球）：只做位置的平移衔接，不缩放字形 */
export function SharedPiece({ id, className, children, as = "span" }: SharedPieceProps) {
  const reduced = useMotionReduced();
  if (reduced) {
    const Tag = as;
    return (
      <Tag className={className} data-shared-motion="off">
        {children}
      </Tag>
    );
  }
  const Tag = as === "div" ? m.div : m.span;
  return (
    <Tag layoutId={id} layout="position" transition={SPRING_STAGE} className={clsx("inline-flex", className)} data-shared-motion="on">
      {children}
    </Tag>
  );
}
