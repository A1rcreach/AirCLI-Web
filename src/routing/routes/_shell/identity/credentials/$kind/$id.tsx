import { createFileRoute, notFound } from "@tanstack/react-router";
import { CredentialDetail } from "../../../../../../modules/identity/CredentialDetail";
import { isCredentialKind } from "../../../../../../modules/identity/model";

export const Route = createFileRoute("/_shell/identity/credentials/$kind/$id")({
  beforeLoad: ({ params }) => {
    if (!isCredentialKind(params.kind)) throw notFound();
  },
  component: function CredentialRoute() {
    const { kind, id } = Route.useParams();
    return <CredentialDetail kind={isCredentialKind(kind) ? kind : "remote"} id={id} />;
  },
});
