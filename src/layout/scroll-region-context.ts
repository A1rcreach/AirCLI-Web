import { createContext, useContext } from "react";

export interface ScrollRegionContextValue {
  readonly scrolled: boolean;
}

export const ScrollRegionContext = createContext<ScrollRegionContextValue>({ scrolled: false });

/** 读取最近外层 ScrollRegion 是否已离开顶部（scrollTop > 1），仅在布尔值翻转时触发更新。 */
export function useScrollRegionScrolled(): boolean {
  return useContext(ScrollRegionContext).scrolled;
}
