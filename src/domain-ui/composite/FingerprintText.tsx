import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";

/**
 * 证书指纹与 SHA-256 摘要：一行等宽、永不折行，配一键复制。
 * compact 模式（如抽屉详情窄栏）固定展示“前 12 位…后 8 位”的呼吸感摘要，避免 64 位长串被硬截断显得紧迫；
 * 常规宽屏模式显示全文并支持横向滚动。读屏与悬停始终提供完整值。
 */
export function FingerprintText({
  value,
  compact = false,
  className,
}: {
  value: string;
  compact?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(id);
  }, [copied]);
  if (!value) return <span className="text-fg-tertiary">—</span>;
  const short = value.length > 22 ? value.slice(0, 12) + "…" + value.slice(-8) : value;
  return (
    <span className={clsx("inline-flex max-w-full min-w-0 items-center gap-1.5", !compact && "flex", className)}>
      <code
        title={value}
        aria-label={value}
        className={clsx(
          "min-w-0 whitespace-nowrap rounded-md border border-line-subtle/70 bg-inset/70 px-2.5 py-1 font-mono text-xs leading-5 tracking-tight text-fg-secondary",
          compact ? "truncate" : "flex-1 overflow-x-auto [scrollbar-width:none]",
        )}
      >
        {compact ? (
          <span aria-hidden>{short}</span>
        ) : (
          <>
            <span aria-hidden className="narrow:hidden">{short}</span>
            <span aria-hidden className="hidden narrow:inline">{value}</span>
          </>
        )}
      </code>
      <button
        type="button"
        aria-label={copied ? t("common.copied") : t("common.copy")}
        title={copied ? t("common.copied") : t("common.copy")}
        onClick={() => void navigator.clipboard?.writeText(value).then(() => setCopied(true))}
        className={clsx(
          "inline-flex size-7 shrink-0 items-center justify-center rounded-md text-fg-tertiary outline-none transition-colors duration-fast hover:bg-hover hover:text-fg focus-visible:ring-2 focus-visible:ring-focus",
          copied && "bg-state-success-soft text-state-success",
        )}
      >
        {copied ? <Check aria-hidden className="size-3.5" /> : <Copy aria-hidden className="size-3.5" />}
      </button>
    </span>
  );
}
