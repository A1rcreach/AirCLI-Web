import { createContext } from "react";
import type { CommandBusStore } from "./store";

export const CommandBusContext = createContext<CommandBusStore | null>(null);
