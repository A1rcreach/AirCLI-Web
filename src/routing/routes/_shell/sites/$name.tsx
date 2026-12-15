import { createFileRoute } from "@tanstack/react-router";
import { SiteDetail } from "../../../../modules/sites/SiteDetail";

export const Route = createFileRoute("/_shell/sites/$name")({
  component: function SiteRoute() {
    return <SiteDetail name={Route.useParams().name} search={Route.useSearch()} />;
  },
});
