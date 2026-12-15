import { createFileRoute, Outlet } from "@tanstack/react-router";
import { CredentialsView } from "../../../../modules/identity/CredentialsView";
import { parseCredentialSearch } from "../../../../modules/identity/model";

export const Route = createFileRoute("/_shell/identity/credentials")({
  validateSearch: parseCredentialSearch,
  component: function CredentialsRoute() {
    return <CredentialsView kind={Route.useSearch().kind ?? "client"} detail={<Outlet />} />;
  },
});
