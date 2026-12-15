import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ServiceDetail } from "../../../../modules/services/ServiceDetail";

export const Route = createFileRoute("/_shell/services/$name")({
  component: function ServiceRoute() {
    const { name } = Route.useParams();
    const { q, phase, runtime } = Route.useSearch();
    return (
      <ServiceDetail key={name} name={name} search={{ q, phase, runtime }}>
        <Outlet />
      </ServiceDetail>
    );
  },
});
