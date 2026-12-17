import { forwardRef, useId, useState } from "react";
import { clsx } from "clsx";

interface OtpFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** 位数填满时调用（自动提交） */
  onComplete?: (value: string) => void;
  length?: number;
  description?: string;
  disabled?: boolean;
  autoFocus?: boolean;
}

/**
 * 分段验证码输入：一个真实的数字输入框（可粘贴、可被密码管理器与系统一次性验证码填充、读屏器按普通输入框读），
 * 上面叠一排分段格子做视觉；当前格有光标高亮，填满时回调 onComplete。
 */
export const OtpField = forwardRef<HTMLInputElement, OtpFieldProps>(function OtpField({ label, value, onChange, onComplete, length = 6, description, disabled, autoFocus }, ref) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const digits = value.split("");
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="type-label text-fg-secondary">
        {label}
      </label>
      <div className="relative">
        <input
          ref={ref}
          id={id}
          name="totp"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={length}
          autoFocus={autoFocus}
          disabled={disabled}
          value={value}
          aria-describedby={description ? id + "-d" : undefined}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => {
            const next = e.target.value.replace(/\D/g, "").slice(0, length);
            onChange(next);
            if (next.length === length) onComplete?.(next);
          }}
          className="absolute inset-0 z-10 w-full cursor-text font-mono tracking-[2em] text-transparent caret-transparent opacity-0 outline-none disabled:cursor-not-allowed"
        />
        <div aria-hidden className="grid gap-2" style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }}>
          {Array.from({ length }, (_, i) => {
            const current = focused && (i === digits.length || (i === length - 1 && digits.length === length));
            return (
              <span
                key={i}
                className={clsx(
                  "grid h-13 place-items-center rounded-md border bg-(--input-bg) font-mono text-xl text-fg shadow-highlight transition-[border-color,box-shadow] duration-fast",
                  current ? "border-accent shadow-[0_0_0_3px_var(--color-accent-tint)]" : digits[i] ? "border-line-strong" : "border-(--input-border)",
                  disabled && "opacity-60",
                )}
              >
                {digits[i] ?? (current ? <span className="h-5 w-px animate-term-cursor bg-accent" /> : null)}
              </span>
            );
          })}
        </div>
      </div>
      {description ? (
        <p id={id + "-d"} className="text-xs text-fg-tertiary">
          {description}
        </p>
      ) : null}
    </div>
  );
});
