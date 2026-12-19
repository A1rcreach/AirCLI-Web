import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_shell/governance/")({
  beforeLoad: () => {
    throw redirect({ to: "/governance/enroll", replace: true });
  },
});
