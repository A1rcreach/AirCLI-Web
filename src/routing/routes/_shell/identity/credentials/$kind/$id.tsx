import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { CredentialDetail } from "../../../../../../modules/identity/CredentialDetail";
import { isCredentialKind } from "../../../../../../modules/identity/model";

/** 凭据详情：列表的 ?kind 与路径里的类别保持一致（client 是默认，不写进地址）。 */
export const Route = createFileRoute("/_shell/identity/credentials/$kind/$id")({
  beforeLoad: ({ params, search }) => {
    if (!isCredentialKind(params.kind)) throw notFound();
    const want = params.kind === "client" ? undefined : params.kind;
    if (search.kind !== want) throw redirect({ to: "/identity/credentials/$kind/$id", params, search: { ...search, kind: want } });
  },
  component: function CredentialRoute() {
    const { kind, id } = Route.useParams();
    return <CredentialDetail kind={isCredentialKind(kind) ? kind : "client"} id={id} />;
  },
});
