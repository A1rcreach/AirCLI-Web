import { createContext, useContext, type ReactNode } from "react";

export type ToastTone = "neutral" | "success" | "warning" | "danger" | "info";

export interface ToastInput {
  title: ReactNode;
  description?: ReactNode;
  tone?: ToastTone;
  durationMs?: number;
}

export const ToastContext = createContext<((toast: ToastInput) => void) | null>(null);

export function useToast(): (toast: ToastInput) => void {
  const notify = useContext(ToastContext);
  if (!notify) throw new Error("useToast 必须在 ToastProvider 内使用");
  return notify;
}
