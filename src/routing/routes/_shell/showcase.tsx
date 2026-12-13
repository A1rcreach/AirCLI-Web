import { createFileRoute } from "@tanstack/react-router";
import { ShowcasePage } from "../../../modules/showcase/ShowcasePage";

export const Route = createFileRoute("/_shell/showcase")({
  component: ShowcasePage,
});
