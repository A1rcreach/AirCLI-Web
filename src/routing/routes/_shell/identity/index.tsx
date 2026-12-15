import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_shell/identity/")({
  beforeLoad: () => {
    throw redirect({ to: "/identity/accounts", replace: true });
  },
});
