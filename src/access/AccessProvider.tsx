import type { ReactNode } from "react";
import { AccessContext } from "./access-context";
import { DEMO_SESSION } from "./demo-session";
import type { Session } from "./model";

export function AccessProvider({ children, session = DEMO_SESSION }: { children: ReactNode; session?: Session }) {
  return <AccessContext.Provider value={session}>{children}</AccessContext.Provider>;
}
