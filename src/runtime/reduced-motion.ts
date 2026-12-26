import { useSyncExternalStore } from "react";
import { isMotionReduced, subscribeMotionReduced } from "../primitive/reduced-motion";

/** React 组件用：偏好变化时自动重渲染 */
export function useMotionReduced(): boolean {
  return useSyncExternalStore(subscribeMotionReduced, isMotionReduced, () => false);
}
