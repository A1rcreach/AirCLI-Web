import { createFileRoute } from "@tanstack/react-router";
import { SsoTicketsPage } from "../../../../../modules/sso/SsoPage";

export const Route = createFileRoute("/_shell/governance/sso/tickets")({
  component: SsoTicketsPage,
});
