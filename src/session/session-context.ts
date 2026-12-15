import { createContext, useContext } from "react";
import type { SessionSource } from "./source";

/** 会话数据源经应用装配点注入。 */
export const SessionContext = createContext<SessionSource | null>(null);

export function useSession(): SessionSource {
  const source = useContext(SessionContext);
  if (!source) throw new Error("缺少会话数据源（AppProviders 注入）");
  return source;
}
