import { useState, type ReactNode } from "react";
import { CommandBusContext } from "./context";
import { CommandBusStore } from "./store";

/** 命令总线唯一挂载点（应用 Provider 组合处）。 */
export function CommandBusProvider({ children }: { children: ReactNode }) {
  const [bus] = useState(() => new CommandBusStore());
  return <CommandBusContext.Provider value={bus}>{children}</CommandBusContext.Provider>;
}
