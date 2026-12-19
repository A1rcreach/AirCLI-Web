import { createFileRoute } from "@tanstack/react-router";
import { SsoPage } from "../../../../modules/sso/SsoPage";

export const Route = createFileRoute("/_shell/governance/sso")({
  component: () => <SsoPage />,
});
