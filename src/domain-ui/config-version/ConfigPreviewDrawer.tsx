import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { FileDiff, RefreshCw, RotateCcw, TriangleAlert } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { describeCause, useAvailability } from "../../access";
import { ControlError } from "../../control";
import type { ConfigDiffPlan } from "../../contract/contract";
import { Skeleton } from "../../components/base/Skeleton";
import { Button } from "../../components/base/Button";
import { Drawer } from "../../components/base/Drawer";
import { TextField } from "../../components/base/TextField";
import { useToast } from "../../components/base/toast-context";
import { ActionButton } from "../composite/ActionButton";
import { ErrorCallout } from "../composite/ErrorCallout";
import { InlineError } from "../composite/InlineError";
import { ConfigDiffView } from "./ConfigDiffView";
import type { ConfigPreviewAdapter, ConfigPreviewRequest } from "./types";

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

function requestKey(req: ConfigPreviewRequest | null): string {
  if (!req) return "none";
  return req.kind === "rollback" ? "rollback:" + req.revision : "current";
}

export interface ConfigPreviewDrawerProps {
  open: boolean;
  onClose: () => void;
  adapter: ConfigPreviewAdapter;
  /** 本次待确认的变更；为 null 时不发起预演 */
  request: ConfigPreviewRequest | null;
}

/**
 * 面向未来的配置变更门禁抽屉：只负责一次待提交变更（当前草稿或回滚至指定历史版本）的
 * 差量预演、风险与校验确认、备注与长按确认提交。不含历史列表、分页或键盘巡检。
 * 以 scopeKey + 请求作为会话键，打开、切换作用域或切换请求时对称重置内部状态。
 */
export function ConfigPreviewDrawer(props: ConfigPreviewDrawerProps) {
  const sessionKey = props.open
    ? "open:" + props.adapter.scopeKey + ":" + requestKey(props.request)
    : "closed";
  return <ConfigPreviewDrawerSession key={sessionKey} {...props} />;
}

function ConfigPreviewDrawerSession({ open, onClose, adapter, request }: ConfigPreviewDrawerProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const toast = useToast();
  const previewAvail = useAvailability(adapter.previewOp, adapter.resource);
  const active = open && request !== null;

  const [plan, setPlan] = useState<ConfigDiffPlan | null>(null);
  const [previewLoading, setPreviewLoading] = useState(() => active);
  const [previewError, setPreviewError] = useState<unknown>(null);
  const [note, setNote] = useState("");
  const [committing, setCommitting] = useState(false);
  const [commitError, setCommitError] = useState<unknown>(null);
  const [conflictDetected, setConflictDetected] = useState(false);

  const adapterRef = useRef(adapter);
  const requestRef = useRef(request);
  useLayoutEffect(() => {
    adapterRef.current = adapter;
    requestRef.current = request;
  });

  const previewCtrlRef = useRef<AbortController | null>(null);
  const previewGenRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      previewCtrlRef.current?.abort();
    };
  }, []);

  const fetchPreviewAsync = useCallback(async (req: ConfigPreviewRequest) => {
    previewCtrlRef.current?.abort();
    const ctrl = new AbortController();
    previewCtrlRef.current = ctrl;
    const gen = ++previewGenRef.current;
    try {
      const result = await adapterRef.current.fetchPreview(req, ctrl.signal);
      if (gen !== previewGenRef.current || ctrl.signal.aborted || !mountedRef.current) return;
      setPlan(result);
      setPreviewError(null);
    } catch (err) {
      if (gen !== previewGenRef.current || ctrl.signal.aborted || isAbortError(err) || !mountedRef.current) return;
      setPlan(null);
      setPreviewError(err);
    } finally {
      if (gen === previewGenRef.current && mountedRef.current) setPreviewLoading(false);
    }
  }, []);

  const loadPreview = useCallback(
    (req: ConfigPreviewRequest) => {
      setPreviewLoading(true);
      setPreviewError(null);
      setCommitError(null);
      setConflictDetected(false);
      void fetchPreviewAsync(req);
    },
    [fetchPreviewAsync],
  );

  const requestKind = request?.kind ?? null;
  const requestRevision = request?.kind === "rollback" ? request.revision : null;

  useEffect(() => {
    if (!open || requestKind === null) return;
    if (previewAvail.state !== "available") return;
    void fetchPreviewAsync(
      requestKind === "rollback" && requestRevision !== null
        ? { kind: "rollback", revision: requestRevision }
        : { kind: "current" },
    );
  }, [open, requestKind, requestRevision, previewAvail.state, fetchPreviewAsync]);

  const isRollbackMode = request?.kind === "rollback";
  const rollbackRevision = request?.kind === "rollback" ? request.revision : null;
  const commitOp = isRollbackMode ? (adapter.rollbackOp ?? adapter.writeOp) : adapter.writeOp;
  const rollbackUnsupported = isRollbackMode && !adapter.rollbackOp;

  const hasBlockingIssue = Boolean(plan?.issues?.some((issue) => issue.severity === "error"));

  const handleCommit = async () => {
    const req = requestRef.current;
    if (!plan || committing || !req) return;
    setCommitting(true);
    setCommitError(null);
    setConflictDetected(false);
    try {
      await adapterRef.current.commit(req, plan, note.trim());
      toast({
        title:
          req.kind === "rollback"
            ? t("configVersion.preview.rolledBack", { revision: String(req.revision) })
            : t("configVersion.preview.committed"),
        tone: "success",
      });
      adapterRef.current.onCommitted?.();
      if (!mountedRef.current) return;
      onClose();
    } catch (err) {
      if (!mountedRef.current) return;
      if (err instanceof ControlError && err.code === "AIR-CONFLICT") setConflictDetected(true);
      setCommitError(err);
    } finally {
      if (mountedRef.current) setCommitting(false);
    }
  };

  const titleKey =
    adapter.domain === "compose"
      ? "configVersion.preview.title.compose"
      : adapter.domain === "systemd_unit"
        ? "configVersion.preview.title.systemd_unit"
        : "configVersion.preview.title.gateway";

  const commitBlockedReason =
    adapter.readOnlyReason ??
    (rollbackUnsupported ? t("configVersion.preview.rollbackUnsupported") : undefined) ??
    (previewLoading ? t("common.loading") : undefined) ??
    (!plan || !plan.changed ? t("configVersion.diff.noChange") : undefined) ??
    (hasBlockingIssue ? t("configVersion.preview.blockedByIssues") : undefined) ??
    (committing ? t("common.loading") : undefined) ??
    (conflictDetected ? t("configVersion.conflict.title") : undefined);

  const showFooterCommit = plan !== null && previewAvail.state === "available";

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      size="xl"
      side="right"
      title={t(titleKey)}
      description={
        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs text-fg-tertiary">
          <span className="text-fg-secondary">{adapter.targetLabel}</span>
          {adapter.path ? <span className="truncate">{adapter.path}</span> : null}
        </span>
      }
      footer={
        showFooterCommit ? (
          <div className="flex w-full flex-col gap-3">
            <TextField
              label={t("configVersion.preview.noteLabel")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("configVersion.preview.notePlaceholder")}
              disabled={committing || Boolean(adapter.readOnlyReason)}
            />
            <div className="flex flex-wrap items-center justify-end gap-2">
              <ActionButton
                op={commitOp}
                resource={adapter.resource}
                subject={adapter.targetLabel}
                icon={
                  isRollbackMode ? (
                    <RotateCcw aria-hidden className="size-3.5" />
                  ) : (
                    <FileDiff aria-hidden className="size-3.5" />
                  )
                }
                variant="primary"
                size="sm"
                blocked={commitBlockedReason}
                onRun={() => void handleCommit()}
              >
                {isRollbackMode && rollbackRevision !== null
                  ? t("configVersion.preview.commitRollback", { revision: String(rollbackRevision) })
                  : t("configVersion.preview.commitCurrent")}
              </ActionButton>
            </div>
          </div>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-medium text-fg-secondary">
            <FileDiff aria-hidden className="size-4 text-accent-fg" />
            <span>
              {isRollbackMode && rollbackRevision !== null
                ? t("configVersion.preview.modeRollback", { revision: String(rollbackRevision) })
                : t("configVersion.preview.modeCurrent")}
            </span>
          </div>
          {request && previewAvail.state === "available" ? (
            <Button
              variant="ghost"
              size="sm"
              icon={<RefreshCw aria-hidden className="size-3.5" />}
              onClick={() => loadPreview(request)}
              disabled={previewLoading}
            >
              {t("configVersion.preview.refresh")}
            </Button>
          ) : null}
        </div>

        {conflictDetected ? (
          <div
            role="alert"
            className="flex flex-col gap-2.5 rounded-lg border border-state-danger/40 bg-state-danger-soft p-3 text-xs text-state-danger"
          >
            <div className="flex items-start gap-2">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              <div className="flex flex-col gap-1">
                <strong className="font-semibold">{t("configVersion.conflict.title")}</strong>
                <p className="text-fg-secondary">{t("configVersion.conflict.body")}</p>
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                variant="secondary"
                size="sm"
                icon={<RefreshCw aria-hidden className="size-3.5" />}
                onClick={() => {
                  if (request) loadPreview(request);
                }}
              >
                {t("configVersion.conflict.refresh")}
              </Button>
            </div>
          </div>
        ) : commitError ? (
          <InlineError error={commitError} />
        ) : null}

        {previewAvail.state === "unavailable" ? (
          <p className="rounded-lg border border-line-subtle bg-inset/60 p-4 text-sm text-fg-tertiary">
            {describeCause(previewAvail.cause, i18n)}
          </p>
        ) : previewLoading || previewAvail.state === "pending" ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-20 w-full rounded-lg" label={t("common.loading")} />
            <Skeleton className="h-64 w-full rounded-lg" label={t("common.loading")} />
          </div>
        ) : previewError ? (
          <ErrorCallout error={previewError} onRetry={() => request && loadPreview(request)} />
        ) : plan ? (
          <ConfigDiffView plan={plan} />
        ) : null}
      </div>
    </Drawer>
  );
}
