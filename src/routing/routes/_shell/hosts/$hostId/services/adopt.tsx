import { createFileRoute } from "@tanstack/react-router";
import { AdoptWizard } from "../../../../../../modules/services/AdoptWizard";
import { parseAdoptSearch } from "../../../../../../modules/services/search";

export const Route = createFileRoute("/_shell/hosts/$hostId/services/adopt")({
  validateSearch: parseAdoptSearch,
  component: function HostAdoptRoute() {
    return <AdoptWizard search={Route.useSearch()} />;
  },
});
