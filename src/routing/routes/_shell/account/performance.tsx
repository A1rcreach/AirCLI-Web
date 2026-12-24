import { createFileRoute } from "@tanstack/react-router";
import { AccountPerformancePage } from "../../../../modules/account/AccountPerformancePage";

export const Route = createFileRoute("/_shell/account/performance")({
  component: function AccountPerformanceRoute() {
    return <AccountPerformancePage />;
  },
});
