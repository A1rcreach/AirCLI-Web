import { Popover } from "radix-ui";
import { useId, useState, type ReactNode } from "react";
import { useUILocale } from "./ui-locale-context";
import { Button } from "./Button";
import type { ButtonSize } from "./button-styles";

interface TypeToConfirmButtonProps {
  children: ReactNode;
  /** 必须逐字输入的名字：操作对象的名字（服务名、账号名、站点名……），和 GitHub 删除仓库时输入仓库名一样 */
  phrase: string;
  onConfirm: () => void;
  size?: ButtonSize;
  icon?: ReactNode;
  unavailableReason?: string;
  className?: string;
}

/** 高危操作的另一种确认方式（ui.confirm_method = type）：输入操作对象的名字后才能确认。与按住确认等价，不依赖长按。 */
export function TypeToConfirmButton({ children, phrase, onConfirm, size = "md", icon, unavailableReason, className }: TypeToConfirmButtonProps) {
  const labels = useUILocale();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const inputId = useId();
  if (unavailableReason) {
    return (
      <Button variant="danger" size={size} icon={icon} unavailableReason={unavailableReason} className={className}>
        {children}
      </Button>
    );
  }
  const match = typed.trim() === phrase;
  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setTyped("");
      }}
    >
      <Popover.Trigger asChild>
        <Button variant="danger" size={size} icon={icon} className={className}>
          {children}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content side="top" sideOffset={8} collisionPadding={12} className="z-(--z-popover) w-72 rounded-lg border border-line bg-overlay p-3 shadow-overlay animate-pop-in">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!match) return;
              setOpen(false);
              setTyped("");
              onConfirm();
            }}
          >
            <label htmlFor={inputId} className="type-label block text-fg">
              {labels.confirmTypePrompt} <code className="rounded-xs bg-inset px-1 font-mono text-xs text-state-danger">{phrase}</code>
            </label>
            <input
              id={inputId}
              autoFocus
              autoComplete="off"
              spellCheck={false}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              className="mt-2 h-8 w-full rounded-md border border-line bg-inset px-2 font-mono text-sm text-fg outline-none focus-visible:border-accent"
            />
            <div className="mt-3 flex justify-end gap-2">
              <Popover.Close asChild>
                <Button size="sm" variant="ghost">
                  {labels.confirmCancel}
                </Button>
              </Popover.Close>
              <Button size="sm" variant="danger" type="submit" unavailableReason={match ? undefined : labels.confirmTypeMismatch}>
                {labels.confirmOk}
              </Button>
            </div>
          </form>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
