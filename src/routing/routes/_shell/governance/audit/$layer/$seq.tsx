import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { AuditDetail } from "../../../../../../modules/audit/AuditDetail";

export const Route = createFileRoute("/_shell/governance/audit/$layer/$seq")({
  beforeLoad: ({ params, search }) => {
    if ((params.layer !== "authz" && params.layer !== "exec") || !/^\d+$/.test(params.seq)) throw notFound();
    const want = params.layer === "exec" ? "exec" : undefined;
    if (search.layer !== want) throw redirect({ to: "/governance/audit/$layer/$seq", params, search: { ...search, layer: want } });
  },
  component: function GovAuditDetailRoute() {
    const { layer, seq } = Route.useParams();
    return <AuditDetail layer={layer === "exec" ? "exec" : "authz"} seq={Number(seq)} search={Route.useSearch()} />;
  },
});
