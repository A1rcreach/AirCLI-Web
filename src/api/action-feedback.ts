import { createContext, useContext } from "react";

export interface ActionError {
  readonly message: string;
  readonly code: string | null;
  readonly requestId: string | null;
  readonly status: number | null;
  readonly cause: unknown;
}

export type ActionSuccessMessage = string | { title: string; description?: string };

/** 写操作反馈端口：由应用组合层注入 toast 与 i18n 实现，使 src/api 零反向依赖 UI 与文案层。 */
export interface ActionFeedback {
  readonly onSuccess: (message: ActionSuccessMessage) => void;
  readonly onError: (error: ActionError) => void;
}

const NOOP_FEEDBACK: ActionFeedback = {
  onSuccess: () => undefined,
  onError: () => undefined,
};

export const ActionFeedbackContext = createContext<ActionFeedback>(NOOP_FEEDBACK);

export function useActionFeedback(): ActionFeedback {
  return useContext(ActionFeedbackContext);
}
