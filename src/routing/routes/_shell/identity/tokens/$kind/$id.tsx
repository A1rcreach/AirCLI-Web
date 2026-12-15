import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { TokenDetail } from "../../../../../../modules/identity/TokenDetail";
import { isTokenKind } from "../../../../../../modules/identity/model";

/** 凭据详情：列表的 ?kind 与路径里的类别保持一致（client 是默认，不写进地址）。 */
export const Route = createFileRoute("/_shell/identity/tokens/$kind/$id")({
  beforeLoad: ({ params, search }) => {
    if (!isTokenKind(params.kind)) throw notFound();
    const want = params.kind === "client" ? undefined : params.kind;
    if (search.kind !== want) throw redirect({ to: "/identity/tokens/$kind/$id", params, search: { ...search, kind: want } });
  },
  component: function TokenRoute() {
    const { kind, id } = Route.useParams();
    return <TokenDetail kind={isTokenKind(kind) ? kind : "client"} id={id} />;
  },
});
