import { createFileRoute } from "@tanstack/react-router";
import { SiteDetail } from "../../../../../../modules/sites/SiteDetail";

export const Route = createFileRoute("/_shell/hosts/$hostId/sites/$name")({
  component: function HostSiteDetailRoute() {
    return <SiteDetail name={Route.useParams().name} search={Route.useSearch()} />;
  },
});
