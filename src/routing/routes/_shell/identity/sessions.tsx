import { createFileRoute } from "@tanstack/react-router";
import { SessionsView } from "../../../../modules/identity/SessionsView";

export const Route = createFileRoute("/_shell/identity/sessions")({
  component: SessionsView,
});
