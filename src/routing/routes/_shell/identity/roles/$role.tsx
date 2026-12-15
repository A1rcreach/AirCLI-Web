import { createFileRoute } from "@tanstack/react-router";
import { RoleDetail } from "../../../../../modules/identity/RoleDetail";
import { parseRoleSearch } from "../../../../../modules/identity/model";

export const Route = createFileRoute("/_shell/identity/roles/$role")({
  validateSearch: parseRoleSearch,
  component: function RoleRoute() {
    return <RoleDetail name={Route.useParams().role} search={Route.useSearch()} />;
  },
});
