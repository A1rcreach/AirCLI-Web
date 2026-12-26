import type { ReactNode } from "react";
import { useUILocale } from "./ui-locale-context";

interface FieldFrameProps {
  id: string;
  label: ReactNode;
  description?: ReactNode;
  error?: ReactNode;
  optional?: boolean;
  children: ReactNode;
}

/** 表单字段外框：标签、说明、错误三段，输入框、选择框共用，保证对齐与无障碍关联一致。 */
export function FieldFrame({ id, label, description, error, optional, children }: FieldFrameProps) {
  const labels = useUILocale();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="type-label flex items-center gap-2 text-fg-secondary">
        {label}
        {optional ? <span className="text-xs font-normal text-fg-tertiary">{labels.fieldOptional}</span> : null}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-state-danger" role="alert">
          {error}
        </p>
      ) : description ? (
        <p id={`${id}-desc`} className="text-xs text-fg-tertiary">
          {description}
        </p>
      ) : null}
    </div>
  );
}
