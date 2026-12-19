import { createFileRoute, Outlet } from "@tanstack/react-router";
import { CredentialsView } from "../../../../../modules/identity/CredentialsView";

export const Route = createFileRoute("/_shell/governance/identity/credentials")({
  component: function GovCredentialsRoute() {
    return <CredentialsView detail={<Outlet />} />;
  },
});
