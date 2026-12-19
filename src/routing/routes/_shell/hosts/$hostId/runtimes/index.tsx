import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_shell/hosts/$hostId/runtimes/")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/hosts/$hostId/runtimes/$kind", params: { hostId: params.hostId, kind: "systemd" }, replace: true });
  },
});
