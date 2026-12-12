import { Select as S } from "radix-ui";
import { Check, ChevronDown } from "lucide-react";
import { useId, type ReactNode } from "react";
import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";
import { FieldFrame } from "./field-frame";
import { controlFrameClassName, describedBy } from "./field-control";

export interface SelectOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

interface SelectProps {
  label: ReactNode;
  options: readonly SelectOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  description?: ReactNode;
  error?: ReactNode;
  disabled?: boolean;
}

export function Select({ label, options, value, defaultValue, onValueChange, placeholder, description, error, disabled }: SelectProps) {
  const id = useId();
  const { t } = useI18n();
  return (
    <FieldFrame id={id} label={label} description={description} error={error}>
      <S.Root value={value} defaultValue={defaultValue} onValueChange={onValueChange} disabled={disabled}>
        <S.Trigger
          id={id}
          aria-describedby={describedBy(id, error, description)}
          aria-invalid={Boolean(error) || undefined}
          data-invalid={Boolean(error)}
          className={clsx(controlFrameClassName, "justify-between text-left outline-none focus-visible:border-(--color-focus) data-[placeholder]:text-fg-tertiary disabled:opacity-60")}
        >
          <S.Value placeholder={placeholder ?? t("select.placeholder")} />
          <S.Icon>
            <ChevronDown aria-hidden className="size-4 text-fg-tertiary" />
          </S.Icon>
        </S.Trigger>
        <S.Portal>
          <S.Content
            position="popper"
            sideOffset={6}
            className="z-(--z-popover) max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-hidden rounded-md border border-line bg-overlay p-1 shadow-overlay animate-pop-in"
          >
            <S.Viewport>
              {options.map((option) => (
                <S.Item
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  className="relative flex h-8 cursor-default select-none items-center rounded-sm pl-7 pr-2 text-sm text-fg outline-none data-[disabled]:text-fg-disabled data-[highlighted]:bg-hover"
                >
                  <S.ItemIndicator className="absolute left-2 inline-flex">
                    <Check aria-hidden className="size-3.5 text-accent-fg" />
                  </S.ItemIndicator>
                  <S.ItemText>{option.label}</S.ItemText>
                </S.Item>
              ))}
            </S.Viewport>
          </S.Content>
        </S.Portal>
      </S.Root>
    </FieldFrame>
  );
}
