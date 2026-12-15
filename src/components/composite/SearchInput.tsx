import { Search, X } from "lucide-react";
import { clsx } from "clsx";
import { controlFrameClassName } from "../base/field-control";

/** 工具条里的搜索框：没有可见标签（label 给读屏），左边放大镜，有内容时右边一个清空按钮。 */
export function SearchInput({ label, value, onChange, placeholder, clearLabel, mono, className }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string; clearLabel: string; mono?: boolean; className?: string }) {
  return (
    <div className={clsx(controlFrameClassName, className)}>
      <Search aria-hidden className="size-3.5 shrink-0 text-fg-tertiary" />
      <input
        type="search"
        aria-label={label}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={clsx("h-full min-w-0 flex-1 bg-transparent outline-none focus-visible:shadow-none placeholder:text-fg-tertiary [&::-webkit-search-cancel-button]:hidden", mono && "font-mono text-xs")}
      />
      {value ? (
        <button type="button" aria-label={clearLabel} onClick={() => onChange("")} className="rounded-sm p-0.5 text-fg-tertiary hover:bg-hover hover:text-fg">
          <X aria-hidden className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}
