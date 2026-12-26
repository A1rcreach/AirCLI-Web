import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";

/**
 * 零依赖表单草稿状态机（useFormDraft）。
 *
 * - initial 快照：打开表单时的基准值；draft 为当前编辑值。
 * - dirty：draft 与 initial 是否存在差异（默认逐字段 Object.is，可注入比较器）。
 * - setField / patch：更新字段并清除该字段已有错误。
 * - reset：回到当前 initial，或用新的基准值重建草稿（例如切换编辑对象）。
 * - errors：字段级校验错误；validate 运行校验器并写入错误表。
 * - submitting：与提交管道配合的提交态；submit 负责校验、置位、执行与收尾。
 */

export type FormErrors<T> = Partial<Record<keyof T, string>>;

export type FormValidator<T> = (draft: T) => FormErrors<T> | undefined;

export interface UseFormDraftOptions<T extends object> {
  validate?: FormValidator<T>;
  equals?: (a: T[keyof T], b: T[keyof T]) => boolean;
}

export interface FormDraft<T extends object> {
  readonly initial: T;
  readonly draft: T;
  readonly dirty: boolean;
  readonly errors: FormErrors<T>;
  readonly hasErrors: boolean;
  readonly submitting: boolean;
  setField<K extends keyof T>(field: K, value: T[K]): void;
  patch(values: Partial<T>): void;
  /** 不传参数回到当前 initial；传入新基准值时同时替换 initial 与 draft */
  reset(nextInitial?: T): void;
  setFieldError<K extends keyof T>(field: K, message: string | undefined): void;
  clearErrors(): void;
  /** 运行校验器（参数优先，否则用 options.validate），写入并返回错误表 */
  validate(validator?: FormValidator<T>): FormErrors<T>;
  setSubmitting(submitting: boolean): void;
  /**
   * 提交：先校验，存在错误则返回 false；否则置 submitting，执行 action。
   * action 抛错时向上传递，submitting 总会复位。成功返回 true。
   */
  submit(action: (draft: T) => void | Promise<void>, validator?: FormValidator<T>): Promise<boolean>;
}

function hasAnyError<T>(errors: FormErrors<T>): boolean {
  return Object.values(errors).some((m) => typeof m === "string" && m.length > 0);
}

function dropErrors<T extends object>(errors: FormErrors<T>, fields: readonly (keyof T)[]): FormErrors<T> {
  if (!fields.some((f) => f in errors)) return errors;
  return Object.fromEntries(Object.entries(errors).filter(([k]) => !fields.includes(k as keyof T))) as FormErrors<T>;
}

export function useFormDraft<T extends object>(initialValues: T, options: UseFormDraftOptions<T> = {}): FormDraft<T> {
  const [initial, setInitial] = useState<T>(initialValues);
  const [draft, setDraft] = useState<T>(initialValues);
  const [errors, setErrors] = useState<FormErrors<T>>({});
  const [submitting, setSubmitting] = useState(false);

  // 最新值引用：让回调保持稳定引用，同时读到最新草稿
  const latest = useRef({ draft, initial, options });
  useEffect(() => {
    latest.current = { draft, initial, options };
  });

  const dirty = useMemo(() => {
    const eq = options.equals ?? Object.is;
    const keys = new Set([...Object.keys(initial), ...Object.keys(draft)]) as Set<keyof T>;
    for (const k of keys) {
      if (!eq(draft[k], initial[k])) return true;
    }
    return false;
  }, [draft, initial, options.equals]);

  const setField = useCallback(<K extends keyof T>(field: K, value: T[K]) => {
    setDraft((prev) => (Object.is(prev[field], value) ? prev : { ...prev, [field]: value }));
    setErrors((prev) => dropErrors(prev, [field]));
  }, []);

  const patch = useCallback((values: Partial<T>) => {
    setDraft((prev) => ({ ...prev, ...values }));
    setErrors((prev) => dropErrors(prev, Object.keys(values) as (keyof T)[]));
  }, []);

  const reset = useCallback((nextInitial?: T) => {
    const base = nextInitial ?? latest.current.initial;
    if (nextInitial !== undefined) setInitial(nextInitial);
    setDraft(base);
    setErrors({});
  }, []);

  const setFieldError = useCallback(<K extends keyof T>(field: K, message: string | undefined) => {
    setErrors((prev) => {
      if (message === undefined || message === "") return dropErrors(prev, [field]);
      return { ...prev, [field]: message };
    });
  }, []);

  const clearErrors = useCallback(() => setErrors({}), []);

  const validate = useCallback((validator?: FormValidator<T>): FormErrors<T> => {
    const fn = validator ?? latest.current.options.validate;
    const next = fn?.(latest.current.draft) ?? {};
    setErrors(next);
    return next;
  }, []);

  const submit = useCallback(
    async (action: (draft: T) => void | Promise<void>, validator?: FormValidator<T>): Promise<boolean> => {
      const fn = validator ?? latest.current.options.validate;
      if (fn) {
        const found = fn(latest.current.draft);
        setErrors(found ?? {});
        if (found && hasAnyError(found)) return false;
      }
      // 同步刷新提交态，调用方在 action 执行期间即可观察到 submitting
      flushSync(() => setSubmitting(true));
      try {
        await action(latest.current.draft);
        return true;
      } finally {
        setSubmitting(false);
      }
    },
    [],
  );

  return {
    initial,
    draft,
    dirty,
    errors,
    hasErrors: hasAnyError(errors),
    submitting,
    setField,
    patch,
    reset,
    setFieldError,
    clearErrors,
    validate,
    setSubmitting,
    submit,
  };
}
