import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_shell/governance/settings/")({
  beforeLoad: () => {
    throw redirect({ to: "/governance/settings/$category", params: { category: "appearance" }, replace: true });
  },
});
