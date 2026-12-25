import { createFileRoute } from "@tanstack/react-router";
import { TokensPage } from "../../../../../modules/fleet/TokensPage";

export const Route = createFileRoute("/_shell/governance/enroll/tokens")({
  component: TokensPage,
});
