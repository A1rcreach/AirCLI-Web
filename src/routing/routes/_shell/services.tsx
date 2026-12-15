import { createFileRoute, Outlet, useParams } from "@tanstack/react-router";
import { ServicesPage } from "../../../modules/services/ServicesPage";
import { parseServiceSearch } from "../../../modules/services/model";

export const Route = createFileRoute("/_shell/services")({
  validateSearch: parseServiceSearch,
  component: function ServicesRoute() {
    const { name } = useParams({ strict: false }) as { name?: string };
    return <ServicesPage search={Route.useSearch()} selected={name ?? null} detail={<Outlet />} />;
  },
});
