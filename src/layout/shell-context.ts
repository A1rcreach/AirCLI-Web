import { createContext, useContext, type Dispatch, type SetStateAction } from "react";

/** 页面放进详情面板的内容的标题与关闭行为（内容本身经 portal 渲染进面板） */
export interface InspectorMeta {
  title: string;
  onClose: () => void;
}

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
  /** 详情面板的内容挂载点（面板打开时才有） */
  inspectorHost: HTMLElement | null;
  setInspectorHost: Dispatch<SetStateAction<HTMLElement | null>>;
  inspectorMeta: InspectorMeta | null;
  setInspectorMeta: (meta: InspectorMeta | null) => void;
}

export const ShellContext = createContext<ShellState | null>(null);

export function useShell(): ShellState {
  const value = useContext(ShellContext);
  if (!value) throw new Error("useShell 必须在 AppShell 内使用");
  return value;
}
