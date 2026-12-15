import { createFileRoute } from "@tanstack/react-router";
import { AdoptWizard } from "../../../../modules/services/AdoptWizard";
import { parseAdoptSearch } from "../../../../modules/services/model";

export const Route = createFileRoute("/_shell/services/adopt")({
  validateSearch: parseAdoptSearch,
  component: function AdoptRoute() {
    return <AdoptWizard search={Route.useSearch()} />;
  },
});
