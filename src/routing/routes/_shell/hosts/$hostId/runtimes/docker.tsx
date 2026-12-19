import { createFileRoute } from "@tanstack/react-router";
import { RuntimesPage } from "../../../../../../modules/runtimes/RuntimesPage";

export const Route = createFileRoute("/_shell/hosts/$hostId/runtimes/docker")({
  component: function HostDockerRuntimeRoute() {
    return <RuntimesPage kind="docker" />;
  },
});
