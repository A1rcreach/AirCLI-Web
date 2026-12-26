import type { Ref } from "react";
import { Search, X } from "lucide-react";
import { clsx } from "clsx";
import { controlFrameClassName } from "./field-control";
import { useUILocale } from "./ui-locale-context";

export type SearchInputVariant = "default" | "pill" | "compact";

export interface SearchInputProps {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly placeholder?: string;
  readonly clearLabel?: string;
  readonly variant?: SearchInputVariant;
  readonly mono?: boolean;
  readonly autoFocus?: boolean;
  readonly className?: string;
  readonly inputRef?: Ref<HTMLInputElement>;
  readonly shortcutHint?: string;
}

const VARIANT_CLASSES: Record<SearchInputVariant, string> = {
  default: controlFrameClassName,
  pill:
    "flex h-8 w-full items-center gap-2 rounded-full border border-line-subtle bg-(--card-bg)/75 px-3 text-xs text-fg " +
    "backdrop-blur-(--surface-blur) transition-[border-color,box-shadow,background-color] duration-fast ease-out " +
    "hover:border-line focus-within:border-accent focus-within:shadow-[0_0_0_3px_var(--color-accent-tint)]",
  compact:
    "flex h-8 w-full items-center gap-2 rounded-lg border border-line-subtle bg-inset px-2.5 text-xs text-fg " +
    "transition-[border-color,box-shadow,background-color] duration-fast ease-out " +
    "hover:border-line focus-within:border-accent focus-within:shadow-[0_0_0_3px_var(--color-accent-tint)]",
};

/**
 * 统一搜索框原语：外层容器承载边框、底色与毛玻璃，内部 Flex 顺序排布放大镜、透明输入框与一键清空按钮。
 * 彻底杜绝 input 自身 backdrop-blur 形成层叠上下文吞掉左侧搜索图标的问题。
 */
export function SearchInput({
  label,
  value,
  onChange,
  placeholder,
  clearLabel,
  variant = "default",
  mono,
  autoFocus,
  className,
  inputRef,
  shortcutHint,
}: SearchInputProps) {
  const uiLocale = useUILocale();
  const resolvedClearLabel = clearLabel ?? uiLocale.searchClear;

  return (
    <div className={clsx(VARIANT_CLASSES[variant], className)}>
      <Search aria-hidden strokeWidth={1.75} className="size-3.5 shrink-0 text-fg-tertiary" />
      <input
        ref={inputRef}
        type="search"
        aria-label={label}
        value={value}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        className={clsx(
          "h-full min-w-0 flex-1 bg-transparent outline-none focus-visible:shadow-none placeholder:text-fg-tertiary [&::-webkit-search-cancel-button]:hidden",
          mono && "font-mono text-xs",
        )}
      />
      {value ? (
        <button
          type="button"
          aria-label={resolvedClearLabel}
          onClick={() => onChange("")}
          className="inline-flex shrink-0 items-center justify-center rounded-full p-0.5 text-fg-tertiary transition-colors duration-fast hover:bg-hover hover:text-fg"
        >
          <X aria-hidden className="size-3.5" />
        </button>
      ) : shortcutHint ? (
        <kbd
          aria-hidden
          className="hidden shrink-0 rounded-xs border border-line-subtle bg-inset px-1.5 py-0.5 font-mono text-2xs leading-none text-fg-tertiary narrow:inline-block"
        >
          {shortcutHint}
        </kbd>
      ) : null}
    </div>
  );
}
