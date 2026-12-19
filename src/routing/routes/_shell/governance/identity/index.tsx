import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_shell/governance/identity/")({
  beforeLoad: () => {
    throw redirect({ to: "/governance/identity/accounts", replace: true });
  },
});
