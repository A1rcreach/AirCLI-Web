import { createFileRoute } from "@tanstack/react-router";
import { EnrollPage } from "../../../../../modules/nodes/EnrollPage";

export const Route = createFileRoute("/_shell/governance/enroll/setup")({
  component: EnrollPage,
});
