import { createFileRoute } from "@tanstack/react-router";
import { AlertDeliveryPage } from "../../../../modules/alert-delivery/AlertDeliveryPage";
import { parseAlertDeliverySearch } from "../../../../modules/alert-delivery/search";

export const Route = createFileRoute("/_shell/governance/alert-delivery")({
  validateSearch: parseAlertDeliverySearch,
  component: function GovAlertDeliveryRoute() {
    const search = Route.useSearch();
    const navigate = Route.useNavigate();
    return (
      <AlertDeliveryPage
        tab={search.tab}
        onTabChange={(tab) => {
          void navigate({ search: { tab }, replace: true });
        }}
      />
    );
  },
});
