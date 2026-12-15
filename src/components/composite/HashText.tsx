/** 哈希、指纹等长十六进制串：默认显示前 12 位，悬停给全文，读屏读全文。 */
export function HashText({ value, size = 12 }: { value: string; size?: number }) {
  if (!value) return <span className="text-fg-tertiary">—</span>;
  const short = value.length > size ? value.slice(0, size) + "…" : value;
  return (
    <span title={value} aria-label={value} className="font-mono text-xs">
      {short}
    </span>
  );
}
