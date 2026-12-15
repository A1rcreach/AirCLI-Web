import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { AuditDetail } from "../../../../../modules/audit/AuditDetail";

/** 审计条目详情：层与列表的 ?layer 保持一致（执行审计的条目要读执行层的窗口）。 */
export const Route = createFileRoute("/_shell/audit/$layer/$seq")({
  beforeLoad: ({ params, search }) => {
    if ((params.layer !== "authz" && params.layer !== "exec") || !/^\d+$/.test(params.seq)) throw notFound();
    const want = params.layer === "exec" ? "exec" : undefined;
    if (search.layer !== want) throw redirect({ to: "/audit/$layer/$seq", params, search: { ...search, layer: want } });
  },
  component: function AuditDetailRoute() {
    const { layer, seq } = Route.useParams();
    return <AuditDetail layer={layer === "exec" ? "exec" : "authz"} seq={Number(seq)} search={Route.useSearch()} />;
  },
});
