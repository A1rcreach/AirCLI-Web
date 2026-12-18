import type { ReactNode } from "react";
import { AppClientContext, type AppClient } from "./client-context";

export function AppClientProvider({ client, children }: { client: AppClient; children: ReactNode }) {
  return <AppClientContext.Provider value={client}>{children}</AppClientContext.Provider>;
}
