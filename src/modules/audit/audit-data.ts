import { createContext, useContext } from "react";
import type { PagedDomainResult } from "../../api";
import type { DecisionRecord, ExecRecord } from "./source";

/**
 * 列表页读到的记录，详情子路由直接用它（同一份数据，不重复请求）；只有当前层的那份有值。
 * “选中行、写后重读列表”走通用的 list-detail，审计这里不再有第二套。
 */
export interface AuditData {
  layer: "authz" | "exec";
  authz: PagedDomainResult<DecisionRecord> | null;
  exec: PagedDomainResult<ExecRecord> | null;
}

export const AuditDataContext = createContext<AuditData | null>(null);

export function useAuthzData(): PagedDomainResult<DecisionRecord> {
  const { authz } = useAuditData();
  if (!authz) throw new Error("当前不是授权审计层");
  return authz;
}

export function useExecData(): PagedDomainResult<ExecRecord> {
  const { exec } = useAuditData();
  if (!exec) throw new Error("当前不是执行审计层");
  return exec;
}

export function useAuditData(): AuditData {
  const v = useContext(AuditDataContext);
  if (!v) throw new Error("审计详情必须在审计列表页内渲染");
  return v;
}
