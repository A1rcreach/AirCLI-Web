import { createFileRoute } from "@tanstack/react-router";
import { SsoOidcPage } from "../../../../../modules/sso/SsoPage";

export const Route = createFileRoute("/_shell/governance/sso/oidc")({
  component: SsoOidcPage,
});
