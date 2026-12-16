import type { ReactNode } from "react";
import type { OpName } from "./model";
import { useAdminVisible } from "./admin-visible";

/** 管理员专属的高危入口：只在 useAdminVisible 为真时画出里面的内容 */
export function AdminOnly({ op, resource, children }: { op: OpName; resource?: string; children: ReactNode }) {
  return useAdminVisible(op, resource) ? <>{children}</> : null;
}
