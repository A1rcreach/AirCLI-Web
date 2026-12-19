import { createFileRoute } from "@tanstack/react-router";
import { SsoUsersPage } from "../../../../../modules/sso/SsoPage";

export const Route = createFileRoute("/_shell/governance/sso/users")({
  validateSearch: (s: Record<string, unknown>): { view?: "sessions" } => ({
    view: s.view === "sessions" ? "sessions" : undefined,
  }),
  component: function GovernanceSsoUsersRoute() {
    const { view } = Route.useSearch();
    return <SsoUsersPage view={view === "sessions" ? "sessions" : "accounts"} />;
  },
});
