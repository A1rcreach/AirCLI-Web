import { createFileRoute } from "@tanstack/react-router";
import { TokensView } from "../../../../../modules/identity/TokensView";

export const Route = createFileRoute("/_shell/governance/identity/tokens")({
  component: TokensView,
});
