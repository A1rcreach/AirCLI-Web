import type { ComponentType } from "react";
import { clsx } from "clsx";
import { Tooltip } from "../../components/base/Tooltip";
import { useI18n } from "../../i18n/i18n-context";
import type { SettingDesc, SettingValue } from "../../settings/catalog";
import type { SettingControl, SettingHint } from "../../settings/hints";
import { OrderedListControl } from "./OrderedListControl";
import { PatternListControl } from "./PatternListControl";
import type { Resolved } from "../../settings/resolve";
import { SequenceListControl } from "./SequenceListControl";

export interface SettingControlProps {
  readonly desc: SettingDesc;
  readonly hint: SettingHint | undefined;
  readonly value: SettingValue;
  readonly resolved: Resolved;
  readonly disabled: boolean;
  readonly reason?: string;
  readonly labelId: string;
  readonly onChange: (value: SettingValue) => void;
  readonly format: (value: SettingValue) => string;
}

type ControlAriaProps = {
  readonly "aria-labelledby": string;
  readonly "aria-disabled": true | undefined;
  readonly "aria-description": string | undefined;
};

function ariaOf(props: SettingControlProps): ControlAriaProps {
  return {
    "aria-labelledby": props.labelId,
    "aria-disabled": props.disabled || undefined,
    "aria-description": props.reason,
  };
}

function asStringArray(value: SettingValue): string[] {
  return Array.isArray(value) ? [...value] : [];
}

function SwitchControl(props: SettingControlProps) {
  const { t } = useI18n();
  const on = props.value === true;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      {...ariaOf(props)}
      onClick={() => !props.disabled && props.onChange(!on)}
      className={clsx(
        "relative inline-flex h-5 w-9 items-center rounded-full border transition-colors duration-normal",
        on ? "border-transparent bg-accent shadow-[0_0_12px_-2px_var(--color-accent-glow)]" : "border-line bg-pressed",
        props.disabled && "opacity-50",
      )}
    >
      <span
        className={clsx(
          "block size-4 rounded-full shadow-raised transition-transform duration-normal ease-spring",
          on ? "translate-x-[17px] bg-fg-on-accent" : "translate-x-0.5 bg-fg",
        )}
      />
      <span className="sr-only">{t(on ? "settings.on" : "settings.off")}</span>
    </button>
  );
}

function SegmentedControl(props: SettingControlProps) {
  const { locale } = useI18n();
  const values = props.desc.values ?? [];
  const label = (v: string) => props.desc.text[locale].values?.[v] ?? v;
  return (
    <div role="radiogroup" {...ariaOf(props)} className="inline-flex rounded-md border border-line-subtle bg-page p-0.5">
      {values.map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={props.value === v}
          aria-disabled={props.disabled || undefined}
          onClick={() => !props.disabled && props.onChange(v)}
          className={clsx(
            "h-7 rounded-sm px-2.5 text-xs transition-colors duration-fast",
            props.value === v ? "bg-raised text-fg shadow-raised" : "text-fg-tertiary hover:text-fg",
          )}
        >
          {label(v)}
        </button>
      ))}
    </div>
  );
}

function SelectControl(props: SettingControlProps) {
  const { locale } = useI18n();
  const values = props.desc.values ?? [];
  const label = (v: string) => props.desc.text[locale].values?.[v] ?? v;
  return (
    <select
      {...ariaOf(props)}
      disabled={props.disabled}
      value={String(props.value)}
      onChange={(e) => props.onChange(e.target.value)}
      className="h-8 rounded-md border border-line bg-surface px-2 text-sm text-fg"
    >
      {values.map((v) => (
        <option key={v} value={v}>
          {label(v)}
        </option>
      ))}
    </select>
  );
}

function SliderControl(props: SettingControlProps) {
  const min = Math.max(props.desc.min ?? 0, props.resolved.floor ?? -Infinity);
  return (
    <div className="flex items-center gap-3">
      <input
        type="range"
        {...ariaOf(props)}
        min={min}
        max={props.desc.max}
        step={props.desc.step ?? 1}
        value={Number(props.value)}
        disabled={props.disabled}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="w-44 accent-(--color-accent)"
      />
      <output className="w-16 text-right font-mono text-xs text-fg-secondary">{props.format(props.value)}</output>
    </div>
  );
}

function KeySequencesControl(props: SettingControlProps) {
  return (
    <SequenceListControl
      value={asStringArray(props.value)}
      targets={props.hint?.sequences?.targets ?? []}
      disabled={props.disabled}
      labelId={props.labelId}
      onChange={(next) => props.onChange([...next])}
    />
  );
}

function PatternsControl(props: SettingControlProps) {
  return (
    <PatternListControl
      value={asStringArray(props.value)}
      pattern={props.desc.pattern}
      maxItems={props.desc.maxItems}
      disabled={props.disabled}
      labelId={props.labelId}
      onChange={(next) => props.onChange([...next])}
    />
  );
}

function OrderedChecklistControl(props: SettingControlProps) {
  const { locale } = useI18n();
  const label = (v: string) => props.desc.text[locale].values?.[v] ?? v;
  return (
    <OrderedListControl
      value={asStringArray(props.value)}
      options={props.desc.values ?? []}
      label={label}
      disabled={props.disabled}
      labelId={props.labelId}
      onChange={props.onChange}
    />
  );
}

function ChecklistControl(props: SettingControlProps) {
  const { locale } = useI18n();
  const selected = new Set(asStringArray(props.value));
  const options = props.desc.values ?? [];
  const label = (v: string) => props.desc.text[locale].values?.[v] ?? v;
  return (
    <div role="group" {...ariaOf(props)} className="flex max-w-sm flex-wrap justify-end gap-1.5">
      {options.map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={selected.has(v)}
          aria-disabled={props.disabled || undefined}
          onClick={() => {
            if (props.disabled) return;
            const next = new Set(selected);
            if (next.has(v)) next.delete(v);
            else next.add(v);
            props.onChange(options.filter((x) => next.has(x)));
          }}
          className={clsx(
            "h-7 rounded-full border px-2.5 font-mono text-2xs transition-colors",
            selected.has(v) ? "border-accent bg-accent-tint text-fg" : "border-line-subtle text-fg-tertiary hover:text-fg",
          )}
        >
          {label(v)}
        </button>
      ))}
    </div>
  );
}

function RulesControl(props: SettingControlProps) {
  const { t } = useI18n();
  const rules = asStringArray(props.value);
  return rules.length === 0 ? (
    <p className="max-w-xs text-right text-xs text-fg-tertiary">{t("settings.rules.empty")}</p>
  ) : (
    <ul className="flex flex-col gap-1 font-mono text-xs text-fg-secondary">
      {rules.map((r) => (
        <li key={r}>{r}</li>
      ))}
    </ul>
  );
}

/**
 * 策略注册表：编译期穷举校验全部 SettingControl。
 * 新增控件类型时 TypeScript 会强制在此补齐对应渲染器，消除冗长 if/else 分派链。
 */
const CONTROL_RENDERERS = {
  switch: SwitchControl,
  segmented: SegmentedControl,
  select: SelectControl,
  slider: SliderControl,
  "key-sequences": KeySequencesControl,
  patterns: PatternsControl,
  "ordered-checklist": OrderedChecklistControl,
  checklist: ChecklistControl,
  rules: RulesControl,
} as const satisfies Record<SettingControl, ComponentType<SettingControlProps>>;

export function SettingControlView({ control, ...props }: SettingControlProps & { readonly control: SettingControl }) {
  const Renderer = CONTROL_RENDERERS[control];
  const node = <Renderer {...props} />;
  return props.reason && props.disabled ? (
    <Tooltip content={props.reason}>
      <span className="inline-flex">{node}</span>
    </Tooltip>
  ) : (
    node
  );
}
