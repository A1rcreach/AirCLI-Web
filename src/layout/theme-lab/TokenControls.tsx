import { clsx } from "clsx";
import { RotateCcw } from "lucide-react";
import {
  formatScalarValue,
  parseScalarValue,
  pickText,
  type ScalarTokenSpec,
  type SelectTokenSpec,
} from "./token-schema";

export function ScalarControl({
  token,
  baseline,
  override,
  isZh,
  onChange,
  onReset,
}: {
  readonly token: ScalarTokenSpec;
  readonly baseline: string;
  readonly override: string | undefined;
  readonly isZh: boolean;
  readonly onChange: (value: string, coalesce?: boolean) => void;
  readonly onReset: () => void;
}) {
  const current = override ?? baseline;
  const changed = override !== undefined && override !== baseline;
  const parsed = parseScalarValue(current);
  const label = pickText(token.label, isZh);

  return (
    <div
      className={clsx(
        "rounded-lg border px-2 py-1.5",
        changed ? "studio-card-active" : "studio-card-subtle",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={clsx("truncate text-[11px] font-medium", changed ? "studio-text-accent" : "studio-text")}
          title={token.name}
        >
          {label}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <span className="studio-text font-mono text-[10.5px] tabular-nums">
            {parsed ? formatScalarValue(parsed.value, parsed.unit || token.unit) : current || "—"}
          </span>
          {changed ? (
            <button
              type="button"
              onClick={onReset}
              aria-label={`${isZh ? "重置" : "Reset"} ${label}`}
              className="studio-text-secondary inline-flex size-4 items-center justify-center rounded hover:bg-(--studio-bg-hover)"
            >
              <RotateCcw className="size-2.5" />
            </button>
          ) : null}
        </div>
      </div>
      {parsed ? (
        <input
          type="range"
          min={token.min}
          max={token.max}
          step={token.step}
          value={parsed.value}
          aria-label={label}
          onChange={(e) => onChange(formatScalarValue(Number(e.target.value), token.unit), true)}
          className="theme-studio-range mt-1 w-full"
        />
      ) : (
        <div className="studio-text-muted mt-0.5 font-mono text-[10px]">
          {token.name}
        </div>
      )}
    </div>
  );
}

export function SelectControl({
  token,
  baseline,
  override,
  isZh,
  onChange,
  onReset,
}: {
  readonly token: SelectTokenSpec;
  readonly baseline: string;
  readonly override: string | undefined;
  readonly isZh: boolean;
  readonly onChange: (value: string) => void;
  readonly onReset: () => void;
}) {
  const current = override ?? baseline;
  const changed = override !== undefined && override !== baseline;
  const label = pickText(token.label, isZh);

  return (
    <div
      className={clsx(
        "flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5",
        changed ? "studio-card-active" : "studio-card-subtle",
      )}
    >
      <span
        className={clsx("truncate text-[11px] font-medium", changed ? "studio-text-accent" : "studio-text")}
        title={token.name}
      >
        {label}
      </span>
      <div className="flex shrink-0 items-center gap-1">
        <select
          value={current}
          aria-label={label}
          onChange={(e) => onChange(e.target.value)}
          className="studio-input rounded border px-1.5 py-0.5 font-mono text-[10.5px]"
        >
          {token.options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {pickText(opt.label, isZh)}
            </option>
          ))}
        </select>
        {changed ? (
          <button
            type="button"
            onClick={onReset}
            aria-label={`${isZh ? "重置" : "Reset"} ${label}`}
            className="studio-text-secondary inline-flex size-4 items-center justify-center rounded hover:bg-(--studio-bg-hover)"
          >
            <RotateCcw className="size-2.5" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
