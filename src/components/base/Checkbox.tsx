import { useId, type ReactNode } from "react";
import { clsx } from "clsx";
import { Check } from "lucide-react";

/** 复选框：原生 input（键盘、表单、读屏都照浏览器的），外观是一个带勾的方块；标签可以带一行说明 */
export function Checkbox({ label, description, checked, onCheckedChange, disabled }: { label: ReactNode; description?: ReactNode; checked: boolean; onCheckedChange: (on: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <label htmlFor={id} className={clsx("group flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-1.5 hover:bg-hover", disabled && "cursor-not-allowed opacity-60")}>
      <span className="relative mt-0.5 grid size-4 shrink-0 place-items-center">
        <input id={id} type="checkbox" className="peer absolute inset-0 cursor-[inherit] appearance-none rounded-xs border border-line-strong bg-(--input-bg) transition-colors duration-fast checked:border-accent checked:bg-accent focus-visible:shadow-[0_0_0_3px_var(--color-accent-tint)]" checked={checked} disabled={disabled} onChange={(e) => onCheckedChange(e.target.checked)} aria-describedby={description ? id + "-desc" : undefined} />
        <Check aria-hidden className="pointer-events-none relative size-3 text-fg-on-accent opacity-0 peer-checked:opacity-100" strokeWidth={3} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm text-fg">{label}</span>
        {description ? (
          <span id={id + "-desc"} className="block text-xs text-fg-tertiary">
            {description}
          </span>
        ) : null}
      </span>
    </label>
  );
}
