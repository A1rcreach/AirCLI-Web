import { createFileRoute } from "@tanstack/react-router";
import { BackupsPage } from "../../../../modules/backups/BackupsPage";
import { parseBackupsSearch } from "../../../../modules/backups/search";

export const Route = createFileRoute("/_shell/governance/backups")({
  validateSearch: parseBackupsSearch,
  component: function GovBackupsRoute() {
    const search = Route.useSearch();
    const navigate = Route.useNavigate();
    return (
      <BackupsPage
        tab={search.tab}
        onTabChange={(tab) => {
          void navigate({ search: { tab }, replace: true });
        }}
      />
    );
  },
});
