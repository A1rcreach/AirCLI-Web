import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";
import { clsx } from "clsx";
import { FieldFrame } from "./field-frame";
import { controlFrameClassName, describedBy } from "./field-control";

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "prefix"> {
  label: ReactNode;
  description?: ReactNode;
  error?: ReactNode;
  optional?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
  /** 用等宽字体：路径、unit 名、ID、令牌 */
  mono?: boolean;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, description, error, optional, leading, trailing, mono, className, id: idProp, ...rest },
  ref,
) {
  const autoId = useId();
  const id = idProp ?? autoId;
  return (
    <FieldFrame id={id} label={label} description={description} error={error} optional={optional}>
      <div className={clsx(controlFrameClassName, rest.disabled && "opacity-60", className)} data-invalid={Boolean(error)}>
        {leading ? <span className="text-fg-tertiary">{leading}</span> : null}
        <input
          ref={ref}
          id={id}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy(id, error, description)}
          className={clsx("h-full min-w-0 flex-1 bg-transparent outline-none focus-visible:shadow-none placeholder:text-fg-tertiary disabled:cursor-not-allowed", mono && "font-mono text-[calc(12.5px*var(--font-scale))]")}
          {...rest}
        />
        {trailing ? <span className="text-fg-tertiary">{trailing}</span> : null}
      </div>
    </FieldFrame>
  );
});
