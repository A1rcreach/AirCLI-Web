import { createFileRoute } from "@tanstack/react-router";
import { PluginFrameRoutePage } from "../../../modules/plugins/PluginsRoutePage";

export const Route = createFileRoute("/_shell/plugins_/$id/$")({
  component: function PluginFrameRoute() {
    const { id, _splat } = Route.useParams();
    return <PluginFrameRoutePage id={id} path={_splat ?? ""} />;
  },
});
