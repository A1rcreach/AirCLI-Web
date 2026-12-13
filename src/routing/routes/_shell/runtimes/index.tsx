import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_shell/runtimes/")({
  beforeLoad: () => {
    throw redirect({ to: "/runtimes/$kind", params: { kind: "systemd" }, replace: true });
  },
});
