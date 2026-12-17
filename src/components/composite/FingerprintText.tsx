import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";

/**
 * 证书指纹等长十六进制串：一行等宽、永不折行，配一键复制。
 * 窄屏只显示首尾（中间以省略号收拢）；宽屏显示全文并可横向滚动。读屏与悬停始终给全文。
 */
export function FingerprintText({ value, className }: { value: string; className?: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(id);
  }, [copied]);
  if (!value) return <span className="text-fg-tertiary">—</span>;
  const short = value.length > 18 ? value.slice(0, 8) + "…" + value.slice(-6) : value;
  return (
    <span className={clsx("flex min-w-0 items-center gap-1.5", className)}>
      <code title={value} aria-label={value} className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-sm bg-pressed px-2 py-1 font-mono text-xs leading-5 text-fg-secondary [scrollbar-width:none]">
        <span aria-hidden className="narrow:hidden">{short}</span>
        <span aria-hidden className="hidden narrow:inline">{value}</span>
      </code>
      <button
        type="button"
        aria-label={copied ? t("common.copied") : t("common.copy")}
        title={copied ? t("common.copied") : t("common.copy")}
        onClick={() => void navigator.clipboard?.writeText(value).then(() => setCopied(true))}
        className={clsx(
          "inline-flex size-8 shrink-0 items-center justify-center rounded-sm text-fg-tertiary outline-none transition-colors duration-fast hover:bg-hover hover:text-fg focus-visible:ring-2 focus-visible:ring-focus",
          copied && "text-state-success",
        )}
      >
        {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
      </button>
    </span>
  );
}
