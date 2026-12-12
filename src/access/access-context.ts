import { createContext, useContext } from "react";
import { decide, type Action, type Decision, type Session } from "./model";

export const AccessContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = useContext(AccessContext);
  if (!session) throw new Error("useSession 必须在 AccessProvider 内使用");
  return session;
}

export function useDecision(action: Action): Decision {
  return decide(useSession(), action);
}
