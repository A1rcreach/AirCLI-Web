import { createContext, useContext } from "react";
import type { LiveResource } from "../../primitive/async";
import type { AuditLimit } from "./search";
import type { DecisionRecord, ExecRecord } from "./source";

/**
 * 列表页读到的窗口，详情子路由直接用它（同一份数据，不重复请求）。只放数据：
 * “选中行、写后重读列表”走通用的 list-detail，审计这里不再有第二套。
 */
export interface AuditData {
  limit: AuditLimit;
  authz: LiveResource<readonly DecisionRecord[]>;
  exec: LiveResource<readonly ExecRecord[]> | null;
}

export const AuditDataContext = createContext<AuditData | null>(null);

export function useAuditData(): AuditData {
  const v = useContext(AuditDataContext);
  if (!v) throw new Error("审计详情必须在审计列表页内渲染");
  return v;
}
