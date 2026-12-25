import { useState } from "react";
import { ChevronDown, ChevronRight, RotateCcw } from "lucide-react";
import {
  detectColorFormat,
  formatColor,
  formatHex,
  oklchToRgba,
  parseCssColor,
  rgbaToOklch,
  type ColorFormat,
} from "./color-engine";
import { pickText, type ColorTokenSpec } from "./token-schema";

const FORMATS: readonly ColorFormat[] = ["oklch", "hex", "hsl", "rgb"];

interface ColorControlProps {
  readonly token: ColorTokenSpec;
  readonly baseline: string;
  readonly override: string | undefined;
  readonly isZh: boolean;
  readonly onChange: (value: string, coalesce?: boolean) => void;
  readonly onReset: () => void;
}

export function ColorControl({ token, baseline, override, isZh, onChange, onReset }: ColorControlProps) {
  const current = override ?? baseline;
  const changed = override !== undefined && override !== baseline;
  const parsed = parseCssColor(current);
  const [expanded, setExpanded] = useState(false);
  const [format, setFormat] = useState<ColorFormat>(() => detectColorFormat(current));
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);

  const label = pickText(token.label, isZh);
  const oklch = parsed ? rgbaToOklch(parsed) : null;
  const displayValue = draft ?? current;

  const commitText = (raw: string) => {
    setDraft(raw);
    const next = parseCssColor(raw);
    if (!next) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    onChange(raw.trim(), false);
  };

  const switchFormat = (nextFmt: ColorFormat) => {
    setFormat(nextFmt);
    if (!parsed) return;
    const formatted = formatColor(parsed, nextFmt);
    setDraft(null);
    setInvalid(false);
    onChange(formatted, false);
  };

  const updateOklch = (patch: Partial<{ l: number; c: number; h: number; a: number }>) => {
    if (!oklch) return;
    const nextRgba = oklchToRgba({ ...oklch, ...patch });
    const formatted = formatColor(nextRgba, format);
    setDraft(null);
    setInvalid(false);
    onChange(formatted, true);
  };

  const handleNativePicker = (hexValue: string) => {
    const picked = parseCssColor(hexValue);
    if (!picked) return;
    const withAlpha = parsed ? { ...picked, a: parsed.a } : picked;
    setDraft(null);
    setInvalid(false);
    onChange(formatColor(withAlpha, format), true);
  };

  return (
    <div
      className="rounded-lg border px-2 py-1.5 transition-colors"
      style={{
        borderColor: changed ? "var(--studio-accent)" : "var(--studio-border-subtle)",
        background: changed ? "var(--studio-bg-active)" : "transparent",
      }}
    >
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-label={`${label} ${isZh ? "展开滑杆" : "toggle sliders"}`}
          className="inline-flex size-5 shrink-0 items-center justify-center rounded transition-colors hover:bg-(--studio-bg-hover)"
          style={{ color: "var(--studio-fg-muted)" }}
        >
          {expanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
        </button>

        {/* 实时色块 + 原生取色器 */}
        <label
          className="theme-studio-swatch-checker relative size-5 shrink-0 cursor-pointer overflow-hidden rounded border"
          style={{ borderColor: "var(--studio-border)" }}
          title={isZh ? "点击打开系统取色器" : "Pick color"}
        >
          <span
            className="block size-full"
            style={{ backgroundColor: parsed ? formatColor(parsed, "rgb") : current || "transparent" }}
          />
          <input
            type="color"
            aria-label={`${label} ${isZh ? "取色器" : "color picker"}`}
            value={formatHex(parsed ?? { r: 0, g: 0, b: 0, a: 1 }, true)}
            onChange={(e) => handleNativePicker(e.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span
              className="truncate text-[11px] font-medium"
              style={{ color: changed ? "var(--studio-accent)" : "var(--studio-fg)" }}
              title={token.name}
            >
              {label}
            </span>
          </div>
          <div className="truncate font-mono text-[9.5px]" style={{ color: "var(--studio-fg-muted)" }}>
            {token.name}
          </div>
        </div>

        <input
          type="text"
          value={displayValue}
          aria-label={label}
          onChange={(e) => commitText(e.target.value)}
          onBlur={() => {
            setDraft(null);
            setInvalid(false);
          }}
          className="w-32 shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10.5px] focus:outline-none"
          style={{
            background: "var(--studio-bg-inset)",
            color: "var(--studio-fg)",
            borderColor: invalid ? "var(--studio-danger)" : "var(--studio-border)",
          }}
        />

        {changed ? (
          <button
            type="button"
            onClick={() => {
              setDraft(null);
              setInvalid(false);
              onReset();
            }}
            aria-label={`${isZh ? "重置" : "Reset"} ${label}`}
            title={`${isZh ? "重置为" : "Reset to"} ${baseline}`}
            className="inline-flex size-5 shrink-0 items-center justify-center rounded transition-colors hover:bg-(--studio-bg-hover)"
            style={{ color: "var(--studio-fg-secondary)" }}
          >
            <RotateCcw className="size-3" />
          </button>
        ) : (
          <span className="size-5 shrink-0" />
        )}
      </div>

      {expanded && oklch ? (
        <div
          className="mt-2 space-y-1.5 border-t pt-2"
          style={{ borderColor: "var(--studio-border-subtle)" }}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px]" style={{ color: "var(--studio-fg-muted)" }}>
              OKLCH
            </span>
            <div className="flex items-center gap-0.5 rounded p-0.5" style={{ background: "var(--studio-bg-inset)" }}>
              {FORMATS.map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => switchFormat(fmt)}
                  className="rounded px-1.5 py-0.5 font-mono text-[9.5px] uppercase transition-colors"
                  style={{
                    background: format === fmt ? "var(--studio-bg-active)" : "transparent",
                    color: format === fmt ? "var(--studio-accent)" : "var(--studio-fg-muted)",
                  }}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>

          <label className="grid grid-cols-[44px_1fr_38px] items-center gap-1.5 text-[10px]">
            <span style={{ color: "var(--studio-fg-secondary)" }}>{isZh ? "明度 L" : "Light L"}</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.005}
              value={oklch.l}
              aria-label={`${label} L`}
              onChange={(e) => updateOklch({ l: Number(e.target.value) })}
              className="theme-studio-range w-full"
            />
            <span className="text-right font-mono tabular-nums" style={{ color: "var(--studio-fg-secondary)" }}>
              {Math.round(oklch.l * 100)}%
            </span>
          </label>

          <label className="grid grid-cols-[44px_1fr_38px] items-center gap-1.5 text-[10px]">
            <span style={{ color: "var(--studio-fg-secondary)" }}>{isZh ? "彩度 C" : "Chroma"}</span>
            <input
              type="range"
              min={0}
              max={0.35}
              step={0.003}
              value={oklch.c}
              aria-label={`${label} C`}
              onChange={(e) => updateOklch({ c: Number(e.target.value) })}
              className="theme-studio-range w-full"
            />
            <span className="text-right font-mono tabular-nums" style={{ color: "var(--studio-fg-secondary)" }}>
              {oklch.c.toFixed(2)}
            </span>
          </label>

          <label className="grid grid-cols-[44px_1fr_38px] items-center gap-1.5 text-[10px]">
            <span style={{ color: "var(--studio-fg-secondary)" }}>{isZh ? "色相 H" : "Hue H"}</span>
            <input
              type="range"
              min={0}
              max={360}
              step={1}
              value={oklch.h}
              aria-label={`${label} H`}
              onChange={(e) => updateOklch({ h: Number(e.target.value) })}
              className="theme-studio-range w-full"
            />
            <span className="text-right font-mono tabular-nums" style={{ color: "var(--studio-fg-secondary)" }}>
              {Math.round(oklch.h)}°
            </span>
          </label>

          <label className="grid grid-cols-[44px_1fr_38px] items-center gap-1.5 text-[10px]">
            <span style={{ color: "var(--studio-fg-secondary)" }}>{isZh ? "透明 A" : "Alpha"}</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={oklch.a}
              aria-label={`${label} Alpha`}
              onChange={(e) => updateOklch({ a: Number(e.target.value) })}
              className="theme-studio-range w-full"
            />
            <span className="text-right font-mono tabular-nums" style={{ color: "var(--studio-fg-secondary)" }}>
              {Math.round(oklch.a * 100)}%
            </span>
          </label>
        </div>
      ) : null}
    </div>
  );
}
