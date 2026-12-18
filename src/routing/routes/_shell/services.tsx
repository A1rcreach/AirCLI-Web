import { createFileRoute, Outlet } from "@tanstack/react-router";
import { parseServiceSearch } from "../../../modules/services/model";

export const Route = createFileRoute("/_shell/services")({
  validateSearch: parseServiceSearch,
  component: function ServicesLayoutRoute() {
    return <Outlet />;
  },
});
