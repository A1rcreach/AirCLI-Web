import { createFileRoute, Outlet } from "@tanstack/react-router";
import { CredentialsView } from "../../../../modules/identity/CredentialsView";

export const Route = createFileRoute("/_shell/identity/credentials")({
  component: function CredentialsRoute() {
    return <CredentialsView detail={<Outlet />} />;
  },
});
