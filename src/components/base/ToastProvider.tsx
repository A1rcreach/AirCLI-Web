import { Toast as T } from "radix-ui";
import { CheckCircle2, AlertTriangle, XCircle, Info, Bell, X } from "lucide-react";
import { useCallback, useState, type ReactNode } from "react";
import { useI18n } from "../../i18n/i18n-context";
import { useSettingValue } from "../../settings";
import { ToastContext, type ToastInput, type ToastTone } from "./toast-context";

const icons: Record<ToastTone, ReactNode> = {
  neutral: <Bell aria-hidden className="size-4 text-fg-secondary" />,
  success: <CheckCircle2 aria-hidden className="size-4 text-state-success" />,
  warning: <AlertTriangle aria-hidden className="size-4 text-state-warning" />,
  danger: <XCircle aria-hidden className="size-4 text-state-danger" />,
  info: <Info aria-hidden className="size-4 text-state-info" />,
};

interface QueuedToast extends ToastInput {
  id: number;
}

let nextId = 1;

/** Toast：右下角堆叠，危险类不自动消失（durationMs 默认取配置项 ui.toast_duration_ms，danger 为无限）。 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const defaultMs = useSettingValue("ui.toast_duration_ms", 5000);
  const [toasts, setToasts] = useState<QueuedToast[]>([]);
  const notify = useCallback((toast: ToastInput) => setToasts((list) => [...list.slice(-3), { ...toast, id: nextId++ }]), []);
  const remove = (id: number) => setToasts((list) => list.filter((x) => x.id !== id));

  return (
    <ToastContext.Provider value={notify}>
      <T.Provider swipeDirection="right">
        {children}
        {toasts.map((toast) => {
          const tone = toast.tone ?? "neutral";
          return (
            <T.Root
              key={toast.id}
              duration={toast.durationMs ?? (tone === "danger" ? Infinity : defaultMs)}
              onOpenChange={(open) => {
                if (!open) remove(toast.id);
              }}
              className="flex w-[min(22rem,calc(100vw-24px))] items-start gap-3 rounded-xl border border-(--overlay-border) bg-(--overlay-bg) p-3.5 pr-2 shadow-(--overlay-shadow) backdrop-blur-(--surface-blur) animate-toast-in data-[swipe=move]:translate-x-(--radix-toast-swipe-move-x) data-[state=closed]:opacity-0 data-[state=closed]:transition-opacity data-[state=closed]:duration-fast"
            >
              <span className="mt-0.5">{icons[tone]}</span>
              <div className="min-w-0 flex-1">
                <T.Title className="type-label text-fg">{toast.title}</T.Title>
                {toast.description ? <T.Description className="mt-0.5 text-xs text-fg-secondary">{toast.description}</T.Description> : null}
              </div>
              <T.Close aria-label={t("toast.close")} className="rounded-sm p-1 text-fg-tertiary hover:bg-hover hover:text-fg">
                <X aria-hidden className="size-3.5" />
              </T.Close>
            </T.Root>
          );
        })}
        <T.Viewport className="fixed bottom-[calc(var(--layout-statusbar-height)+12px)] right-3 z-(--z-toast) flex max-h-dvh flex-col gap-2 outline-none" />
      </T.Provider>
    </ToastContext.Provider>
  );
}
