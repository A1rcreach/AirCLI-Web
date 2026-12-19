import { createFileRoute, Outlet } from "@tanstack/react-router";
import { RolesView } from "../../../../../modules/identity/RolesView";

export const Route = createFileRoute("/_shell/governance/identity/roles")({
  component: () => <RolesView detail={<Outlet />} />,
});
