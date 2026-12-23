import { useId } from "react";
import { clsx } from "clsx";
import { Plus, Trash2 } from "lucide-react";
import type { NotifyMatcherSpec } from "../../contract/contract";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../base/Button";

/** 与后端 internal/primitive/matcher 完全一致的运算符枚举 */
export const MATCHER_OPS = ["=", "!=", "=~", "!~"] as const;
export type MatcherOp = (typeof MATCHER_OPS)[number];

export interface MatcherValidationError {
  readonly index: number;
  readonly field: "name" | "op" | "pattern";
  readonly code: "empty_name" | "invalid_op" | "invalid_regex";
}

const REGEX_OPS: ReadonlySet<string> = new Set(["=~", "!~"]);

export function isMatcherOp(op: string): op is MatcherOp {
  return (MATCHER_OPS as readonly string[]).includes(op);
}

/** 校验单条匹配器规格（非空标签名、合法运算符、正则语法可编译）。 */
export function validateMatcher(spec: NotifyMatcherSpec, index: number): MatcherValidationError | null {
  if (!spec.name.trim()) {
    return { index, field: "name", code: "empty_name" };
  }
  if (!isMatcherOp(spec.op)) {
    return { index, field: "op", code: "invalid_op" };
  }
  if (REGEX_OPS.has(spec.op)) {
    try {
      new RegExp("^(?:" + spec.pattern + ")$");
    } catch {
      return { index, field: "pattern", code: "invalid_regex" };
    }
  }
  return null;
}

/** 校验匹配器列表，返回全部错误项。 */
export function validateMatchers(specs: readonly NotifyMatcherSpec[]): readonly MatcherValidationError[] {
  const out: MatcherValidationError[] = [];
  for (let i = 0; i < specs.length; i++) {
    const err = validateMatcher(specs[i]!, i);
    if (err) out.push(err);
  }
  return out;
}

const SUGGESTED_LABELS = ["topic", "severity", "node_id", "scope", "subject"] as const;

export interface MatcherEditorProps {
  readonly label: string;
  readonly hint?: string;
  readonly value: readonly NotifyMatcherSpec[];
  readonly onChange: (next: readonly NotifyMatcherSpec[]) => void;
  readonly disabled?: boolean;
  /** 允许空列表（如路由的兜底规则允许 0 条匹配器） */
  readonly allowEmpty?: boolean;
}

/**
 * 复用型标签匹配器编辑器：严格对齐契约 NotifyMatcherSpec（name / op / pattern）。
 * 支持 =、!=、=~、!~ 四种运算符与实时正则语法校验。
 */
export function MatcherEditor({
  label,
  hint,
  value,
  onChange,
  disabled = false,
  allowEmpty = true,
}: MatcherEditorProps) {
  const { t } = useI18n();
  const listId = useId();
  const errors = validateMatchers(value);
  const errorByIndex = new Map<number, MatcherValidationError>();
  for (const e of errors) errorByIndex.set(e.index, e);

  const updateAt = (idx: number, patch: Partial<NotifyMatcherSpec>) => {
    const next = value.map((item, i) => (i === idx ? { ...item, ...patch } : item));
    onChange(next);
  };

  const removeAt = (idx: number) => {
    onChange(value.filter((_, i) => i !== idx));
  };

  const addRow = (presetName = "") => {
    onChange([...value, { name: presetName, op: "=", pattern: "" }]);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="type-label text-fg">{label}</span>
          {hint ? <p className="text-xs text-fg-tertiary">{hint}</p> : null}
        </div>
        <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => addRow()}>
          <Plus aria-hidden className="size-3.5" />
          {t("matcher.add")}
        </Button>
      </div>

      <datalist id={listId}>
        {SUGGESTED_LABELS.map((k) => (
          <option key={k} value={k} />
        ))}
      </datalist>

      {value.length === 0 ? (
        <div className="rounded-md border border-dashed border-line-subtle px-3 py-3 text-xs text-fg-tertiary">
          {allowEmpty ? t("matcher.emptyAll") : t("matcher.emptyRequired")}
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {value.map((row, idx) => {
            const err = errorByIndex.get(idx);
            return (
              <li key={idx} className="flex flex-col gap-1">
                <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_minmax(0,1.4fr)_auto] items-center gap-1.5">
                  <input
                    type="text"
                    list={listId}
                    disabled={disabled}
                    value={row.name}
                    placeholder={t("matcher.namePlaceholder")}
                    aria-label={t("matcher.nameLabel", { index: idx + 1 })}
                    aria-invalid={err?.field === "name" ? true : undefined}
                    onChange={(e) => updateAt(idx, { name: e.target.value })}
                    className={clsx(
                      "h-8 min-w-0 rounded-md border bg-page px-2.5 font-mono text-xs text-fg placeholder:text-fg-tertiary focus:border-accent focus:outline-none disabled:opacity-50",
                      err?.field === "name" ? "border-state-danger" : "border-line",
                    )}
                  />
                  <select
                    disabled={disabled}
                    value={row.op}
                    aria-label={t("matcher.opLabel", { index: idx + 1 })}
                    onChange={(e) => updateAt(idx, { op: e.target.value })}
                    className="h-8 rounded-md border border-line bg-page px-2 font-mono text-xs text-fg focus:border-accent focus:outline-none disabled:opacity-50"
                  >
                    {MATCHER_OPS.map((op) => (
                      <option key={op} value={op}>
                        {op}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    disabled={disabled}
                    value={row.pattern}
                    placeholder={REGEX_OPS.has(row.op) ? t("matcher.regexPlaceholder") : t("matcher.patternPlaceholder")}
                    aria-label={t("matcher.patternLabel", { index: idx + 1 })}
                    aria-invalid={err?.field === "pattern" ? true : undefined}
                    onChange={(e) => updateAt(idx, { pattern: e.target.value })}
                    className={clsx(
                      "h-8 min-w-0 rounded-md border bg-page px-2.5 font-mono text-xs text-fg placeholder:text-fg-tertiary focus:border-accent focus:outline-none disabled:opacity-50",
                      err?.field === "pattern" ? "border-state-danger" : "border-line",
                    )}
                  />
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label={t("matcher.remove")}
                    onClick={() => removeAt(idx)}
                    className="grid size-8 place-items-center rounded-md text-fg-tertiary transition-colors hover:bg-hover hover:text-state-danger disabled:opacity-50"
                  >
                    <Trash2 aria-hidden className="size-3.5" />
                  </button>
                </div>
                {err ? (
                  <p role="alert" className="text-2xs text-state-danger">
                    {err.code === "empty_name"
                      ? t("matcher.err.emptyName")
                      : err.code === "invalid_regex"
                        ? t("matcher.err.invalidRegex")
                        : t("matcher.err.invalidOp")}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
