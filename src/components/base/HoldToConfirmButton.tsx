import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";
import { buttonClassName, type ButtonSize } from "./button-styles";
import { Tooltip } from "./Tooltip";

interface HoldToConfirmButtonProps {
  children: ReactNode;
  onConfirm: () => void;
  /** 按住时长（毫秒）：业务页经 ActionButton 传入配置项 ui.confirm_hold_ms 的生效值 */
  holdMs: number;
  size?: ButtonSize;
  icon?: ReactNode;
  unavailableReason?: string;
  className?: string;
}

type Phase = "idle" | "holding" | "done";

/**
 * 高危操作的确认：按住直到进度条走满才触发，中途松开取消。只用于网页；CLI 统一 Y/N。
 * 键盘：按住空格或回车。进度是功能反馈，减少动效时仍保留线性进度。
 */
export function HoldToConfirmButton({ children, onConfirm, holdMs, size = "md", icon, unavailableReason, className }: HoldToConfirmButtonProps) {
  const { t } = useI18n();
  const [phase, setPhase] = useState<Phase>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hintId = useId();

  const cancel = useCallback(() => {
    clearTimeout(timer.current);
    setPhase((p) => (p === "holding" ? "idle" : p));
  }, []);

  const start = useCallback(() => {
    if (unavailableReason || phase !== "idle") return;
    setPhase("holding");
    timer.current = setTimeout(() => {
      setPhase("done");
      onConfirm();
      timer.current = setTimeout(() => setPhase("idle"), 1400);
    }, holdMs);
  }, [holdMs, onConfirm, phase, unavailableReason]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if ((e.key === " " || e.key === "Enter") && !e.repeat) {
      e.preventDefault();
      start();
    }
  };
  const onKeyUp = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === " " || e.key === "Enter") cancel();
  };

  const label = phase === "holding" ? t("confirm.holding") : phase === "done" ? t("confirm.done") : children;
  const button = (
    <button
      type="button"
      className={buttonClassName("danger", size, clsx("overflow-hidden", className))}
      aria-disabled={unavailableReason ? true : undefined}
      aria-describedby={hintId}
      data-phase={phase}
      data-light="danger"
      onPointerDown={(e) => {
        if (e.button === 0) start();
      }}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onBlur={cancel}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 origin-left bg-[rgb(255_255_255/0.28)]"
        style={{
          transform: phase === "idle" ? "scaleX(0)" : "scaleX(1)",
          transitionProperty: "transform",
          transitionTimingFunction: "linear",
          transitionDuration: phase === "holding" ? `${holdMs}ms` : "var(--motion-duration-normal)",
        }}
      />
      <span aria-hidden data-light-layer="" />
      <span className="relative inline-flex items-center gap-2">
        {icon}
        {label}
      </span>
      <span id={hintId} className="sr-only">
        {unavailableReason ?? t("confirm.holdHint", { seconds: (holdMs / 1000).toFixed(1) })}
      </span>
      <span className="sr-only" aria-live="polite">
        {phase === "done" ? t("confirm.done") : ""}
      </span>
    </button>
  );
  return <Tooltip content={unavailableReason ?? t("confirm.holdHint", { seconds: (holdMs / 1000).toFixed(1) })}>{button}</Tooltip>;
}
