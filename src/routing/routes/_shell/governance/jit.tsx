import { createFileRoute } from "@tanstack/react-router";
import { JitPage } from "../../../../modules/jit/JitPage";

export const Route = createFileRoute("/_shell/governance/jit")({
  component: JitPage,
});
