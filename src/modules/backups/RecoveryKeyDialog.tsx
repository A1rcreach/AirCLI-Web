import { useEffect, useRef, useState } from "react";
import { Download, KeyRound, ShieldCheck } from "lucide-react";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Segmented } from "../../components/base/Segmented";
import { TextField } from "../../components/base/TextField";
import { CopyCmdButton } from "./CopyCmdButton";
import { HashText } from "../../components/composite/HashText";
import { InlineError } from "../../components/composite/InlineError";
import { useI18n } from "../../i18n/i18n-context";
import {
  buildRecoveryKeyConvertCommand,
  buildRecoveryKeyPassphraseCliCommand,
  type BackupRecoveryKeyInit,
  type RecoveryKeyFormat,
} from "./model";
import { useSources } from "../../app/sources-context";
import { useRecoveryKeyMutations } from "./query";

export interface RecoveryKeyDialogProps {
  readonly open: boolean;
  readonly mode: "init" | "rotate";
  readonly onOpenChange: (open: boolean) => void;
}

/**
 * 离线 Recovery Key 初始化与轮换仪式：
 * 1) 选择载体格式（airk1… Bech32 / 24 词 BIP-39 助记词），明示可选 Argon2id 口令二次封装 CLI；
 * 2) 一次性展示私钥载体，支持下载 .key 文件与复制；
 * 3) 回输指纹后 8 位确认码后提交 confirm，落库公钥并立即清空内存中的载体。
 */
export function RecoveryKeyDialog({ open, mode, onOpenChange }: RecoveryKeyDialogProps) {
  const { t } = useI18n();
  const source = useSources().backups;
  const mutations = useRecoveryKeyMutations();
  const [generating, setGenerating] = useState(false);
  const [format, setFormat] = useState<RecoveryKeyFormat>("bech32");
  const [pending, setPending] = useState<BackupRecoveryKeyInit | null>(null);
  const [confirmCode, setConfirmCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<unknown>(null);
  const mountedRef = useRef(true);
  const openRef = useRef(open);
  const reqIdRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      reqIdRef.current += 1;
    };
  }, []);

  useEffect(() => {
    openRef.current = open;
    if (!open) {
      reqIdRef.current += 1;
    }
  }, [open]);

  const resetAndClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      // 关闭弹窗时立即作废在途请求并清空内存中的一次性私钥载体
      reqIdRef.current += 1;
      openRef.current = false;
      setGenerating(false);
      setPending(null);
      setConfirmCode("");
      setCodeError(null);
      setApiError(null);
    }
    onOpenChange(nextOpen);
  };

  const handleGenerate = async () => {
    const reqId = ++reqIdRef.current;
    setApiError(null);
    setCodeError(null);
    setGenerating(true);
    try {
      const result = mode === "rotate"
        ? await source.rotateRecoveryKey({ format })
        : await source.initRecoveryKey({ format });
      if (!mountedRef.current || !openRef.current || reqIdRef.current !== reqId) return;
      setPending(result);
    } catch (err) {
      if (!mountedRef.current || !openRef.current || reqIdRef.current !== reqId) return;
      setApiError(err);
    } finally {
      if (mountedRef.current && reqIdRef.current === reqId) {
        setGenerating(false);
      }
    }
  };

  const handleConfirm = async () => {
    if (!pending) return;
    const trimmed = confirmCode.trim().toLowerCase();
    if (trimmed !== pending.confirm_hint.toLowerCase()) {
      setCodeError(t("backups.rk.confirmCodeMismatch"));
      return;
    }
    const reqId = reqIdRef.current;
    setCodeError(null);
    setApiError(null);
    try {
      await mutations.confirm.run({ pending_id: pending.pending_id, code: trimmed });
      if (!mountedRef.current || !openRef.current || reqIdRef.current !== reqId) return;
      resetAndClose(false);
    } catch (err) {
      if (!mountedRef.current || !openRef.current || reqIdRef.current !== reqId) return;
      setApiError(err);
    }
  };

  const handleDownload = () => {
    if (!pending?.carrier) return;
    const blob = new Blob([pending.carrier + "\n"], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aircreach-recovery-${pending.fingerprint.slice(0, 8)}.key`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const passphraseCmd = buildRecoveryKeyPassphraseCliCommand();
  const convertCmd = buildRecoveryKeyConvertCommand();

  return (
    <Dialog open={open} onOpenChange={resetAndClose}>
      <DialogContent
        width="lg"
        title={mode === "rotate" ? t("backups.rk.dialogTitleRotate") : t("backups.rk.dialogTitleInit")}
        description={t("backups.rk.dialogDesc")}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => resetAndClose(false)}>
              {t("common.cancel")}
            </Button>
            {!pending ? (
              <Button
                type="button"
                variant="primary"
                icon={<KeyRound aria-hidden className="size-3.5" />}
                disabled={generating}
                onClick={() => void handleGenerate()}
              >
                {t("backups.rk.generate")}
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                icon={<ShieldCheck aria-hidden className="size-3.5" />}
                disabled={mutations.confirm.isPending || !confirmCode.trim()}
                onClick={() => void handleConfirm()}
              >
                {t("backups.rk.confirmSubmit")}
              </Button>
            )}
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {/* 诚实明示零知识安全边界 */}
          <div className="rounded-lg border border-line-subtle bg-page/70 px-3.5 py-2.5 text-xs leading-relaxed text-fg-secondary">
            <p className="font-medium text-fg">{t("backups.rk.boundaryTitle")}</p>
            <p className="mt-1">{t("backups.rk.boundaryBody")}</p>
          </div>

          {!pending ? (
            <>
              <div className="flex flex-col gap-1.5">
                <span className="type-label text-fg">{t("backups.rk.stepFormat")}</span>
                <Segmented<RecoveryKeyFormat>
                  label={t("backups.rk.stepFormat")}
                  value={format}
                  onValueChange={setFormat}
                  options={[
                    { value: "bech32", label: t("backups.rk.formatBech32") },
                    { value: "mnemonic", label: t("backups.rk.formatMnemonic") },
                  ]}
                />
              </div>

              <div className="border-t border-line-subtle pt-3 text-xs text-fg-secondary">
                <p className="font-medium text-fg">{t("backups.rk.passphraseHintTitle")}</p>
                <p className="mt-1">{t("backups.rk.passphraseHintBody")}</p>
                <div className="mt-2 flex items-center justify-between gap-2 rounded-md border border-line-subtle bg-page px-2.5 py-1.5 font-mono text-2xs text-fg">
                  <code className="overflow-x-auto whitespace-nowrap">{passphraseCmd}</code>
                  <CopyCmdButton text={passphraseCmd} label={t("backups.rk.copyCarrier")} />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 rounded-md border border-line-subtle bg-page px-2.5 py-1.5 font-mono text-2xs text-fg-secondary">
                  <span className="shrink-0 text-fg-tertiary">{t("backups.rk.convertHint")}:</span>
                  <code className="overflow-x-auto whitespace-nowrap">{convertCmd}</code>
                  <CopyCmdButton text={convertCmd} label={t("backups.rk.convertHint")} />
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-lg border border-state-warning/40 bg-state-warning-soft/50 px-3.5 py-2.5 text-xs text-fg">
                {t("backups.rk.onceWarning")}
              </div>

              {pending.previous_snapshots > 0 && pending.previous_key_fp ? (
                <p className="text-xs text-fg-secondary">
                  {t("backups.rk.previousSnapshots", {
                    count: String(pending.previous_snapshots),
                    fp: pending.previous_key_fp,
                  })}
                </p>
              ) : null}

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-fg-tertiary">{t("backups.rk.fingerprint")}</span>
                <div className="flex items-center gap-2">
                  <HashText value={pending.fingerprint} size={16} />
                  <Badge tone="neutral" mono>{pending.confirm_hint}</Badge>
                </div>
              </div>

              {pending.carrier ? (
                <div className="flex flex-col gap-2">
                  <pre
                    data-testid="recovery-key-carrier"
                    className="select-all whitespace-pre-wrap break-all rounded-lg border border-line bg-page px-3.5 py-3 font-mono text-xs leading-relaxed text-fg"
                  >
                    {pending.carrier}
                  </pre>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      icon={<Download aria-hidden className="size-3.5" />}
                      onClick={handleDownload}
                    >
                      {t("backups.rk.downloadFile")}
                    </Button>
                    <CopyCmdButton text={pending.carrier} label={t("backups.rk.copyCarrier")} />
                  </div>
                </div>
              ) : null}

              <TextField
                label={t("backups.rk.confirmCodeLabel")}
                description={t("backups.rk.confirmCodeHint", { hint: pending.confirm_hint })}
                placeholder={pending.confirm_hint}
                value={confirmCode}
                error={codeError ?? undefined}
                onChange={(e) => {
                  setConfirmCode(e.target.value);
                  setCodeError(null);
                }}
              />
            </>
          )}

          {apiError ? <InlineError error={apiError} /> : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
