import { Popover } from "radix-ui";
import { useState, type ReactNode } from "react";
import { useUILocale } from "./ui-locale-context";
import { Button } from "./Button";
import type { ButtonSize, ButtonVariant } from "./button-styles";

interface ConfirmButtonProps {
  children: ReactNode;
  /** 气泡里的确认问题，例如“重启 caddy？” */
  question: ReactNode;
  detail?: ReactNode;
  onConfirm: () => void;
  confirmLabel?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  unavailableReason?: string;
  className?: string;
}

/** 普通写操作的确认：点一下弹出确认气泡，再点“确认”才执行。只用于网页。 */
export function ConfirmButton({ children, question, detail, onConfirm, confirmLabel, variant = "secondary", size = "md", icon, unavailableReason, className }: ConfirmButtonProps) {
  const labels = useUILocale();
  const [open, setOpen] = useState(false);
  if (unavailableReason) {
    return (
      <Button variant={variant} size={size} icon={icon} unavailableReason={unavailableReason} className={className}>
        {children}
      </Button>
    );
  }
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button variant={variant} size={size} icon={icon} className={className}>
          {children}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="top"
          sideOffset={8}
          collisionPadding={12}
          className="z-(--z-popover) w-64 rounded-lg border border-line bg-overlay p-3 shadow-overlay animate-pop-in"
        >
          <p className="type-label text-fg">{question}</p>
          {detail ? <p className="mt-1 text-xs text-fg-tertiary">{detail}</p> : null}
          <div className="mt-3 flex justify-end gap-2">
            <Popover.Close asChild>
              <Button size="sm" variant="ghost">
                {labels.confirmCancel}
              </Button>
            </Popover.Close>
            <Button
              size="sm"
              variant={variant === "danger" ? "danger" : "primary"}
              onClick={() => {
                setOpen(false);
                onConfirm();
              }}
            >
              {confirmLabel ?? labels.confirmOk}
            </Button>
          </div>
          <Popover.Arrow className="fill-(--color-bg-overlay)" width={12} height={6} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
