import { useId, useState } from "react";
import { clsx } from "clsx";
import { Eye, EyeOff, KeyRound, RotateCcw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../base/Button";
import { Badge } from "../base/Badge";

export interface WriteOnlySecretFieldProps {
  /** 服务端是否已配置密钥（来自 has_secret，永不回显明文） */
  readonly hasSecret: boolean;
  /** 新输入的明文密钥；空串表示“留空保持不变” */
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly label: string;
  readonly placeholder?: string;
  readonly hint?: string;
  /** 首次创建且密钥必填时设为 true */
  readonly required?: boolean;
  readonly disabled?: boolean;
  readonly error?: string;
  readonly id?: string;
}

/** 仅当用户输入非空白新密钥时才向写接口提交 secret 字段，确保留空保持原密文不变。 */
export function shouldSendSecret(value: string): boolean {
  return value.trim().length > 0;
}

/**
 * 只写密钥输入框：
 * - hasSecret=true 且未进入替换态时，仅展示“已配置 · 留空保持不变”语义条与“替换密钥”按钮，绝不预填或回显密钥；
 * - 进入替换态后可键入新密钥，或随时点击“取消替换”清空输入并维持原密钥不变。
 */
export function WriteOnlySecretField({
  hasSecret,
  value,
  onChange,
  label,
  placeholder,
  hint,
  required = false,
  disabled = false,
  error,
  id,
}: WriteOnlySecretFieldProps) {
  const { t } = useI18n();
  const autoId = useId();
  const inputId = id ?? autoId;
  const [replacing, setReplacing] = useState(!hasSecret);
  const [revealed, setRevealed] = useState(false);

  const showInput = !hasSecret || replacing || value.length > 0;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="type-label text-fg">
          {label}
          {required && !hasSecret ? <span className="ml-0.5 text-state-danger">*</span> : null}
        </label>
        {hasSecret && showInput ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              onChange("");
              setReplacing(false);
              setRevealed(false);
            }}
            className="inline-flex items-center gap-1 text-2xs text-fg-tertiary transition-colors hover:text-fg disabled:opacity-50"
          >
            <RotateCcw aria-hidden className="size-3" />
            {t("secretField.keepExisting")}
          </button>
        ) : null}
      </div>

      {!showInput ? (
        <div className="flex items-center justify-between gap-3 rounded-md border border-line-subtle bg-page/60 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <KeyRound aria-hidden className="size-3.5 shrink-0 text-fg-tertiary" />
            <Badge tone="success" dot>
              {t("secretField.configured")}
            </Badge>
            <span className="truncate text-xs text-fg-tertiary">{t("secretField.leaveBlankHint")}</span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => setReplacing(true)}
          >
            {t("secretField.replace")}
          </Button>
        </div>
      ) : (
        <div className="relative flex items-center">
          <input
            id={inputId}
            type={revealed ? "text" : "password"}
            autoComplete="new-password"
            spellCheck={false}
            value={value}
            disabled={disabled}
            placeholder={placeholder ?? (hasSecret ? t("secretField.replacePlaceholder") : t("secretField.enterPlaceholder"))}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={error ? true : undefined}
            className={clsx(
              "h-9 w-full rounded-md border bg-page px-3 pr-9 font-mono text-xs text-fg placeholder:text-fg-tertiary transition-colors focus:border-accent focus:outline-none disabled:opacity-50",
              error ? "border-state-danger" : "border-line",
            )}
          />
          <button
            type="button"
            disabled={disabled}
            aria-label={revealed ? t("secretField.hide") : t("secretField.show")}
            onClick={() => setRevealed((v) => !v)}
            className="absolute right-1.5 grid size-7 place-items-center rounded text-fg-tertiary transition-colors hover:bg-hover hover:text-fg"
          >
            {revealed ? <EyeOff aria-hidden className="size-3.5" /> : <Eye aria-hidden className="size-3.5" />}
          </button>
        </div>
      )}

      {error ? (
        <p role="alert" className="text-xs text-state-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-fg-tertiary">{hint}</p>
      ) : null}
    </div>
  );
}
