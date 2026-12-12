import { createContext, useContext } from "react";

export interface ShellState {
  inspectorOpen: boolean;
  setInspectorOpen: (open: boolean) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  /** 窄屏抽屉导航 */
  navOpen: boolean;
  setNavOpen: (open: boolean) => void;
  narrow: boolean;
}

export const ShellContext = createContext<ShellState | null>(null);

export function useShell(): ShellState {
  const value = useContext(ShellContext);
  if (!value) throw new Error("useShell 必须在 AppShell 内使用");
  return value;
}
