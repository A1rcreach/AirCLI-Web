import { createContext, useContext } from "react";

/**
 * 基础原语组件库（src/components/base）内置可访问性文案契约。
 * 默认提供零依赖的英文语义文案；宿主应用在组合根经 UILocaleProvider 一次性桥接自身 i18n，
 * 单个组件仍可通过 props 局部覆盖。
 */
export interface UILocaleLabels {
  readonly toastClose: string;
  readonly selectPlaceholder: string;
  readonly dialogClose: string;
  readonly dialogUnsavedTitle: string;
  readonly dialogUnsavedDescription: string;
  readonly dialogKeepEditing: string;
  readonly dialogDiscard: string;
  readonly confirmHolding: string;
  readonly confirmDone: string;
  readonly confirmHoldHint: (seconds: string) => string;
  readonly confirmCancel: string;
  readonly confirmOk: string;
  readonly confirmTypePrompt: string;
  readonly confirmTypeMismatch: string;
  readonly fieldOptional: string;
  readonly fieldListRemove: (item: string) => string;
  readonly searchClear: string;
  readonly refresh: string;
}

export const DEFAULT_UI_LOCALE: UILocaleLabels = {
  toastClose: "Dismiss notification",
  selectPlaceholder: "Select…",
  dialogClose: "Close",
  dialogUnsavedTitle: "Unsaved changes",
  dialogUnsavedDescription: "Closing will discard your unsaved changes. Discard anyway?",
  dialogKeepEditing: "Keep editing",
  dialogDiscard: "Discard changes",
  confirmHolding: "Keep holding…",
  confirmDone: "Confirmed",
  confirmHoldHint: (seconds) => `Hold for ${seconds}s to confirm; release to cancel. Keyboard: hold Space or Enter.`,
  confirmCancel: "Cancel",
  confirmOk: "Confirm",
  confirmTypePrompt: "Type the name below to confirm:",
  confirmTypeMismatch: "The typed name does not match",
  fieldOptional: "Optional",
  fieldListRemove: (item) => `Remove ${item}`,
  searchClear: "Clear search",
  refresh: "Refresh",
};

export const UILocaleContext = createContext<UILocaleLabels>(DEFAULT_UI_LOCALE);

export function useUILocale(): UILocaleLabels {
  return useContext(UILocaleContext);
}
