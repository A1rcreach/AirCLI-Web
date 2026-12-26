import { useMemo, type ReactNode } from "react";
import { UILocaleContext, useUILocale, type UILocaleLabels } from "./ui-locale-context";

export interface UILocaleProviderProps {
  readonly labels: Partial<UILocaleLabels>;
  readonly children: ReactNode;
}

/** 为基础原语组件子树注入自定义本地化文案（支持局部覆盖并向上继承默认文案）。 */
export function UILocaleProvider({ labels, children }: UILocaleProviderProps) {
  const parent = useUILocale();
  const merged = useMemo<UILocaleLabels>(() => ({ ...parent, ...labels }), [parent, labels]);
  return <UILocaleContext.Provider value={merged}>{children}</UILocaleContext.Provider>;
}
