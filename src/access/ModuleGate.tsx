import type { ReactNode } from "react";
import { useI18n } from "../i18n/i18n-context";
import { useAvailability } from "./access-context";
import type { OpName } from "./model";
import { NoAccessPage } from "./NoAccessPage";

/** 页面级门禁：路由装配处用它包住页面；待定时不渲染内容（不闪无权页），无权时渲染 NoAccessPage。 */
export function ModuleGate({ requires, resource, title, children }: { requires: OpName | null; resource?: string; title: string; children: ReactNode }) {
  if (requires === null) return children;
  return <Gated op={requires} resource={resource} title={title}>{children}</Gated>;
}

function Gated({ op, resource, title, children }: { op: OpName; resource?: string; title: string; children: ReactNode }) {
  const { t } = useI18n();
  const a = useAvailability(op, resource);
  if (a.state === "pending") return <div aria-busy className="flex-1" aria-label={t("access.pending")} />;
  if (a.state === "unavailable") return <NoAccessPage title={title} op={op} cause={a.cause} />;
  return children;
}
