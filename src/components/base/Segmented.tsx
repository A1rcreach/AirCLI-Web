import { clsx } from "clsx";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

/** 分段选择：几个互斥选项排成一条（单选组，键盘与读屏照 radio），用于时间范围这类少量、常切换的选择 */
export function Segmented<T extends string>({ label, options, value, onValueChange, className }: { label: string; options: readonly SegmentedOption<T>[]; value: T; onValueChange: (v: T) => void; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={clsx("inline-flex rounded-md border border-line-subtle bg-page p-0.5", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onValueChange(o.value)}
          className={clsx("h-7 rounded-sm px-2.5 font-mono text-xs transition-colors duration-fast", value === o.value ? "bg-raised text-fg shadow-raised" : "text-fg-tertiary hover:text-fg")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
