import { createFileRoute, notFound } from "@tanstack/react-router";
import { CredentialDetail } from "../../../../../../../modules/identity/CredentialDetail";
import { isCredentialKind } from "../../../../../../../modules/identity/model";

export const Route = createFileRoute("/_shell/governance/identity/credentials/$kind/$id")({
  beforeLoad: ({ params }) => {
    if (!isCredentialKind(params.kind)) throw notFound();
  },
  component: function GovCredentialDetailRoute() {
    const { kind, id } = Route.useParams();
    return <CredentialDetail kind={isCredentialKind(kind) ? kind : "remote"} id={id} />;
  },
});
