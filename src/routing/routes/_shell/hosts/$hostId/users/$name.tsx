import { createFileRoute } from "@tanstack/react-router";
import { HostUserDetailPage } from "../../../../../../modules/host-users/HostUserDetailPage";

export const Route = createFileRoute("/_shell/hosts/$hostId/users/$name")({
  component: function HostUserDetailRoute() {
    return <HostUserDetailPage name={decodeURIComponent(Route.useParams().name)} />;
  },
});
