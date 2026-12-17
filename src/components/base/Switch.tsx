import { Switch as S } from "radix-ui";
import { useId, type ReactNode } from "react";

interface SwitchProps {
  label: ReactNode;
  description?: ReactNode;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
}

export function Switch({ label, description, checked, defaultChecked, onCheckedChange, disabled }: SwitchProps) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex flex-col gap-0.5">
        <label htmlFor={id} className="type-label text-fg">
          {label}
        </label>
        {description ? (
          <p id={`${id}-desc`} className="text-xs text-fg-tertiary">
            {description}
          </p>
        ) : null}
      </div>
      <S.Root
        id={id}
        checked={checked}
        defaultChecked={defaultChecked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        aria-describedby={description ? `${id}-desc` : undefined}
        className="group relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-line bg-pressed transition-colors duration-normal ease-out data-[state=checked]:border-transparent data-[state=checked]:bg-accent data-[state=checked]:shadow-[0_0_12px_-2px_var(--color-accent-glow)] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <S.Thumb className="block size-4 translate-x-0.5 rounded-full bg-fg shadow-raised transition-transform duration-normal ease-spring data-[state=checked]:translate-x-[17px] data-[state=checked]:bg-fg-on-accent group-active:w-5 group-data-[state=checked]:group-active:translate-x-[13px]" />
      </S.Root>
    </div>
  );
}
