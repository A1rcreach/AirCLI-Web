import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import {
  ArrowLeft,
  FileDiff,
  History,
  Info,
  RefreshCw,
  RotateCcw,
  TriangleAlert,
} from "lucide-react";
import { useI18n } from "../../../i18n/i18n-context";
import { describeCause, useAvailability } from "../../../access";
import { ControlError } from "../../../control";
import type {
  ConfigDiffPlan,
  ConfigVersionInfo,
  ConfigVersionResult,
} from "../../../contract/contract";
import { unixSeconds, useNow } from "../../../primitive/time";
import { useNavigationKey, useShortcut } from "../../../primitive/keyboard";
import { Skeleton } from "../../../primitive/loading";
import { Badge } from "../../base/Badge";
import { Button } from "../../base/Button";
import { Drawer } from "../../base/Drawer";
import { Segmented } from "../../base/Segmented";
import { TextField } from "../../base/TextField";
import { useToast } from "../../base/toast-context";
import { ActionButton } from "../ActionButton";
import { ErrorCallout } from "../ErrorCallout";
import { FingerprintText } from "../FingerprintText";
import { InlineError } from "../InlineError";
import { Time } from "../Time";
import { ConfigDiffView } from "./ConfigDiffView";
import type {
  ConfigDrawerTab,
  ConfigPreviewRequest,
  ConfigVersionAdapter,
} from "./types";

const HISTORY_PAGE_SIZE = 20;

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

function sourceLabelKey(source: string):
  | "configVersion.history.source.import"
  | "configVersion.history.source.set"
  | "configVersion.history.source.apply"
  | "configVersion.history.source.rollback"
  | null {
  switch (source) {
    case "import":
      return "configVersion.history.source.import";
    case "set":
      return "configVersion.history.source.set";
    case "apply":
      return "configVersion.history.source.apply";
    case "rollback":
      return "configVersion.history.source.rollback";
    default:
      return null;
  }
}

function formatBytes(size: number): string {
  if (size < 1024) return size + " B";
  if (size < 1024 * 1024) return (size / 1024).toFixed(1) + " KiB";
  return (size / (1024 * 1024)).toFixed(2) + " MiB";
}

export interface ConfigVersionDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTab?: ConfigDrawerTab;
  adapter: ConfigVersionAdapter;
}

/**
 * 统一配置差量预演与不可变历史审计抽屉（Compose / systemd unit / Gateway 共用）。
 * 通过 session key 在打开或 scopeKey 切换时自动对称重置所有内部状态，零同步 effect setState。
 */
export function ConfigVersionDrawer(props: ConfigVersionDrawerProps) {
  const sessionKey = props.open
    ? "open:" + props.adapter.scopeKey + ":" + (props.initialTab ?? "preview")
    : "closed";
  return <ConfigVersionDrawerSession key={sessionKey} {...props} />;
}

function ConfigVersionDrawerSession({
  open,
  onOpenChange,
  initialTab = "preview",
  adapter,
}: ConfigVersionDrawerProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const toast = useToast();
  const now = useNow(30_000);

  const historyAvail = useAvailability(adapter.historyOp, adapter.resource);
  const previewAvail = useAvailability(adapter.previewOp, adapter.resource);
  const canShowCurrentPreview = adapter.hasCurrentPreview !== false;

  const startTab: ConfigDrawerTab =
    initialTab === "preview" && !canShowCurrentPreview ? "history" : initialTab;

  const [tab, setTab] = useState<ConfigDrawerTab>(startTab);
  const [previewReq, setPreviewReq] = useState<ConfigPreviewRequest>({ kind: "current" });

  // 预演状态
  const [plan, setPlan] = useState<ConfigDiffPlan | null>(null);
  const [previewLoading, setPreviewLoading] = useState(
    () => open && startTab === "preview" && canShowCurrentPreview,
  );
  const [previewError, setPreviewError] = useState<unknown>(null);

  // 历史分页状态
  const [versions, setVersions] = useState<ConfigVersionInfo[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [nextBefore, setNextBefore] = useState<number | undefined>(undefined);
  const [historyLoading, setHistoryLoading] = useState(() => open);
  const [loadingMore, setLoadingMore] = useState(false);
  const [historyError, setHistoryError] = useState<unknown>(null);

  // 历史快照详情状态
  const [selectedRevision, setSelectedRevision] = useState<number | null>(null);
  const [snapshot, setSnapshot] = useState<ConfigVersionResult | null>(null);
  const [snapshotError, setSnapshotError] = useState<unknown>(null);

  // 提交状态
  const [note, setNote] = useState("");
  const [committing, setCommitting] = useState(false);
  const [commitError, setCommitError] = useState<unknown>(null);
  const [conflictDetected, setConflictDetected] = useState(false);

  // 竞态隔离：每个异步流独立的 AbortController + 单调代次号
  const adapterRef = useRef(adapter);
  useLayoutEffect(() => {
    adapterRef.current = adapter;
  });

  const previewCtrlRef = useRef<AbortController | null>(null);
  const previewGenRef = useRef(0);
  const historyCtrlRef = useRef<AbortController | null>(null);
  const historyGenRef = useRef(0);
  const snapshotCtrlRef = useRef<AbortController | null>(null);
  const snapshotGenRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      previewCtrlRef.current?.abort();
      historyCtrlRef.current?.abort();
      snapshotCtrlRef.current?.abort();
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
      if (gen === previewGenRef.current && mountedRef.current) {
        setPreviewLoading(false);
      }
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

  const fetchHistoryAsync = useCallback(async (opts?: { append?: boolean; before?: number }) => {
    const append = opts?.append ?? false;
    historyCtrlRef.current?.abort();
    const ctrl = new AbortController();
    historyCtrlRef.current = ctrl;
    const gen = ++historyGenRef.current;

    try {
      const res = await adapterRef.current.fetchHistory(
        { before_revision: opts?.before, limit: HISTORY_PAGE_SIZE },
        ctrl.signal,
      );
      if (gen !== historyGenRef.current || ctrl.signal.aborted || !mountedRef.current) return;
      const incoming = res.versions ?? [];
      setHistoryTotal(res.total);
      setHasMore(res.has_more);
      setNextBefore(res.next_before);
      setHistoryError(null);
      setVersions((prev) => {
        if (!append) return incoming;
        const seen = new Set(prev.map((v) => v.revision));
        return [...prev, ...incoming.filter((v) => !seen.has(v.revision))];
      });
      if (!append) {
        setSelectedRevision((prev) => {
          if (prev !== null && incoming.some((v) => v.revision === prev)) return prev;
          return incoming[0]?.revision ?? null;
        });
      }
    } catch (err) {
      if (gen !== historyGenRef.current || ctrl.signal.aborted || isAbortError(err) || !mountedRef.current) return;
      setHistoryError(err);
    } finally {
      if (gen === historyGenRef.current && mountedRef.current) {
        setHistoryLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  const loadHistory = useCallback(
    (opts?: { append?: boolean; before?: number }) => {
      if (opts?.append) {
        setLoadingMore(true);
      } else {
        setHistoryLoading(true);
        setHistoryError(null);
      }
      void fetchHistoryAsync(opts);
    },
    [fetchHistoryAsync],
  );

  // 打开抽屉时发起初始异步拉取（不在 effect 内同步 setState）
  useEffect(() => {
    if (!open) return;
    if (historyAvail.state === "available") {
      void fetchHistoryAsync();
    }
  }, [open, historyAvail.state, fetchHistoryAsync]);

  useEffect(() => {
    if (!open) return;
    if (startTab === "preview" && previewAvail.state === "available" && canShowCurrentPreview) {
      void fetchPreviewAsync({ kind: "current" });
    }
  }, [open, startTab, previewAvail.state, canShowCurrentPreview, fetchPreviewAsync]);

  // 选中历史版本变化时拉取脱敏快照
  useEffect(() => {
    if (!open || selectedRevision === null || historyAvail.state !== "available") {
      return;
    }
    snapshotCtrlRef.current?.abort();
    const ctrl = new AbortController();
    snapshotCtrlRef.current = ctrl;
    const gen = ++snapshotGenRef.current;

    void adapterRef.current
      .fetchVersion(selectedRevision, ctrl.signal)
      .then((res) => {
        if (gen !== snapshotGenRef.current || ctrl.signal.aborted || !mountedRef.current) return;
        setSnapshot(res);
        setSnapshotError(null);
      })
      .catch((err) => {
        if (gen !== snapshotGenRef.current || ctrl.signal.aborted || isAbortError(err) || !mountedRef.current) return;
        setSnapshot(null);
        setSnapshotError(err);
      });

    return () => {
      ctrl.abort();
    };
  }, [open, selectedRevision, historyAvail.state]);

  // 键盘 J / K / ↑ / ↓ 巡检历史版本列表（走全局唯一 ShortcutProvider）
  const historyNavEnabled = open && tab === "history" && versions.length > 0;
  const stepRevision = useCallback(
    (delta: 1 | -1) => {
      if (versions.length === 0) return;
      setSnapshotError(null);
      setSelectedRevision((cur) => {
        const idx = versions.findIndex((v) => v.revision === cur);
        const next = idx < 0 ? 0 : Math.min(versions.length - 1, Math.max(0, idx + delta));
        return versions[next]?.revision ?? cur;
      });
    },
    [versions],
  );
  useShortcut("config-version.next", historyNavEnabled ? "j" : null, () => stepRevision(1));
  useShortcut("config-version.prev", historyNavEnabled ? "k" : null, () => stepRevision(-1));
  useNavigationKey((e, { inEditable }) => {
    if (!historyNavEnabled || inEditable) return false;
    if (e.key === "ArrowDown") {
      stepRevision(1);
      return true;
    }
    if (e.key === "ArrowUp") {
      stepRevision(-1);
      return true;
    }
    return false;
  }, historyNavEnabled);

  const switchTab = (next: ConfigDrawerTab) => {
    setTab(next);
    if (next === "preview" && !plan && !previewLoading && previewAvail.state === "available") {
      if (previewReq.kind === "rollback" || canShowCurrentPreview) {
        loadPreview(previewReq);
      }
    }
    if (next === "history" && versions.length === 0 && !historyLoading && historyAvail.state === "available") {
      loadHistory();
    }
  };

  const startRollbackPreview = (revision: number) => {
    const req: ConfigPreviewRequest = { kind: "rollback", revision };
    setPreviewReq(req);
    setTab("preview");
    setCommitError(null);
    setConflictDetected(false);
    if (previewAvail.state === "available") {
      loadPreview(req);
    }
  };

  const backToCurrentPreview = () => {
    const req: ConfigPreviewRequest = { kind: "current" };
    setPreviewReq(req);
    setCommitError(null);
    setConflictDetected(false);
    if (previewAvail.state === "available" && canShowCurrentPreview) {
      loadPreview(req);
    }
  };

  const handleRefreshAfterConflict = () => {
    setConflictDetected(false);
    setCommitError(null);
    if (historyAvail.state === "available") {
      loadHistory();
    }
    if (previewAvail.state === "available") {
      loadPreview(previewReq);
    }
  };

  const hasBlockingIssue = Boolean(plan?.issues?.some((issue) => issue.severity === "error"));
  const isRollbackMode = previewReq.kind === "rollback";
  const supportsRollbackCommit = Boolean(adapter.commitRollback && adapter.rollbackOp);
  const supportsCurrentCommit = Boolean(adapter.commitCurrent && adapter.writeOp && canShowCurrentPreview);

  const handleCommit = async () => {
    if (!plan || committing) return;
    setCommitting(true);
    setCommitError(null);
    setConflictDetected(false);
    try {
      if (isRollbackMode && adapter.commitRollback) {
        await adapter.commitRollback(previewReq.revision, plan, note.trim());
        toast({
          title: t("configVersion.preview.rolledBack", { revision: String(previewReq.revision) }),
          tone: "success",
        });
      } else if (!isRollbackMode && adapter.commitCurrent) {
        await adapter.commitCurrent(plan, note.trim());
        toast({
          title: t("configVersion.preview.committed"),
          tone: "success",
        });
      }
      adapter.onCommitted?.();
      if (!mountedRef.current) return;
      setNote("");
      if (historyAvail.state === "available") {
        loadHistory();
      }
      const nextReq: ConfigPreviewRequest = { kind: "current" };
      setPreviewReq(nextReq);
      if (canShowCurrentPreview && previewAvail.state === "available") {
        loadPreview(nextReq);
      } else {
        setTab("history");
      }
    } catch (err) {
      if (!mountedRef.current) return;
      if (err instanceof ControlError && err.code === "AIR-CONFLICT") {
        setConflictDetected(true);
      }
      setCommitError(err);
    } finally {
      if (mountedRef.current) {
        setCommitting(false);
      }
    }
  };

  const titleKey =
    adapter.domain === "compose"
      ? "configVersion.title.compose"
      : adapter.domain === "systemd_unit"
        ? "configVersion.title.systemd_unit"
        : "configVersion.title.gateway";

  const selectedMeta = versions.find((v) => v.revision === selectedRevision) ?? null;
  const selectedMetaSrcKey = selectedMeta ? sourceLabelKey(selectedMeta.source) : null;
  const activeSnapshot = snapshot && snapshot.revision === selectedRevision ? snapshot : null;
  const snapshotLoading =
    selectedRevision !== null && activeSnapshot === null && snapshotError === null && historyAvail.state === "available";

  const commitBlockedReason =
    adapter.readOnlyReason ??
    (previewLoading ? t("common.loading") : undefined) ??
    (!plan || !plan.changed ? t("configVersion.diff.noChange") : undefined) ??
    (hasBlockingIssue ? t("configVersion.preview.blockedByIssues") : undefined) ??
    (committing ? t("common.loading") : undefined);

  const showFooterCommit =
    tab === "preview" &&
    plan !== null &&
    ((isRollbackMode && supportsRollbackCommit) || (!isRollbackMode && supportsCurrentCommit));

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      side="right"
      title={t(titleKey)}
      description={
        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs text-fg-tertiary">
          <span className="text-fg-secondary">{adapter.targetLabel}</span>
          {adapter.path ? <span className="truncate">{adapter.path}</span> : null}
        </span>
      }
      headerAside={
        <Segmented
          label={t("configVersion.tab.switcher")}
          value={tab}
          onValueChange={switchTab}
          options={[
            ...(canShowCurrentPreview || isRollbackMode
              ? [{ value: "preview" as const, label: t("configVersion.tab.preview") }]
              : []),
            { value: "history" as const, label: t("configVersion.tab.history") },
          ]}
        />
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
              {isRollbackMode && adapter.rollbackOp ? (
                <ActionButton
                  op={adapter.rollbackOp}
                  resource={adapter.resource}
                  subject={adapter.targetLabel}
                  icon={<RotateCcw aria-hidden className="size-3.5" />}
                  variant="primary"
                  size="sm"
                  blocked={commitBlockedReason}
                  onRun={() => void handleCommit()}
                >
                  {t("configVersion.preview.commitRollback", { revision: String(previewReq.revision) })}
                </ActionButton>
              ) : adapter.writeOp ? (
                <ActionButton
                  op={adapter.writeOp}
                  resource={adapter.resource}
                  subject={adapter.targetLabel}
                  icon={<FileDiff aria-hidden className="size-3.5" />}
                  variant="primary"
                  size="sm"
                  blocked={commitBlockedReason}
                  onRun={() => void handleCommit()}
                >
                  {t("configVersion.preview.commitCurrent")}
                </ActionButton>
              ) : null}
            </div>
          </div>
        ) : undefined
      }
    >
      {tab === "preview" ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-fg-secondary">
              <FileDiff aria-hidden className="size-4 text-accent-fg" />
              <span>
                {isRollbackMode
                  ? supportsRollbackCommit
                    ? t("configVersion.preview.modeRollback", { revision: String(previewReq.revision) })
                    : t("configVersion.preview.modeCompare", { revision: String(previewReq.revision) })
                  : t("configVersion.preview.modeCurrent")}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {isRollbackMode && canShowCurrentPreview ? (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<ArrowLeft aria-hidden className="size-3.5" />}
                  onClick={backToCurrentPreview}
                >
                  {t("configVersion.preview.backToCurrent")}
                </Button>
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                icon={<RefreshCw aria-hidden className="size-3.5" />}
                onClick={() => loadPreview(previewReq)}
                disabled={previewLoading}
              >
                {t("configVersion.preview.refresh")}
              </Button>
            </div>
          </div>

          {isRollbackMode && !supportsRollbackCommit ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg border border-line-subtle bg-inset/70 px-3 py-2.5 text-xs text-fg-secondary"
            >
              <Info aria-hidden className="mt-0.5 size-3.5 shrink-0 text-accent-fg" />
              <span>
                {t("configVersion.preview.unitRollbackReadOnly", { revision: String(previewReq.revision) })}
              </span>
            </div>
          ) : null}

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
                  onClick={handleRefreshAfterConflict}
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
          ) : previewLoading ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-20 w-full rounded-lg" label={t("common.loading")} />
              <Skeleton className="h-64 w-full rounded-lg" label={t("common.loading")} />
            </div>
          ) : previewError ? (
            <ErrorCallout error={previewError} onRetry={() => loadPreview(previewReq)} />
          ) : plan ? (
            <ConfigDiffView plan={plan} />
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {historyAvail.state === "unavailable" ? (
            <p className="rounded-lg border border-line-subtle bg-inset/60 p-4 text-sm text-fg-tertiary">
              {describeCause(historyAvail.cause, i18n)}
            </p>
          ) : historyLoading && versions.length === 0 ? (
            <div className="grid grid-cols-1 gap-3 narrow:grid-cols-[15rem_minmax(0,1fr)]">
              <Skeleton className="h-72 w-full rounded-lg" label={t("common.loading")} />
              <Skeleton className="h-72 w-full rounded-lg" label={t("common.loading")} />
            </div>
          ) : historyError ? (
            <ErrorCallout error={historyError} onRetry={() => loadHistory()} />
          ) : versions.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-line-subtle bg-inset/50 px-4 py-10 text-center text-sm text-fg-tertiary">
              <History aria-hidden className="size-5" />
              <span>{t("configVersion.history.empty")}</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 narrow:grid-cols-[15.5rem_minmax(0,1fr)]">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs text-fg-tertiary">
                  <span>{t("configVersion.history.total", { total: String(historyTotal || versions.length) })}</span>
                  <span className="hidden font-mono text-2xs narrow:inline">{t("configVersion.history.kbdHint")}</span>
                </div>
                <ul
                  aria-label={t("configVersion.history.listLabel")}
                  className="flex max-h-[30rem] flex-col gap-1 overflow-y-auto overscroll-contain pr-0.5"
                >
                  {versions.map((v) => {
                    const active = v.revision === selectedRevision;
                    const srcKey = sourceLabelKey(v.source);
                    return (
                      <li key={v.revision}>
                        <button
                          type="button"
                          aria-current={active ? "true" : undefined}
                          onClick={() => {
                            setSnapshotError(null);
                            setSelectedRevision(v.revision);
                          }}
                          className={clsx(
                            "flex w-full flex-col gap-1 rounded-lg border px-2.5 py-2 text-left transition-colors duration-fast",
                            active
                              ? "border-accent-fg/40 bg-accent-soft/60 text-fg"
                              : "border-line-subtle/70 bg-inset/50 text-fg-secondary hover:bg-hover hover:text-fg",
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-semibold tabular-nums">v{v.revision}</span>
                            <Badge tone={v.source === "rollback" ? "warning" : "neutral"}>
                              {srcKey ? t(srcKey) : v.source}
                            </Badge>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-2xs text-fg-tertiary">
                            <span className="truncate">{v.author || "—"}</span>
                            <Time ts={unixSeconds(v.created_at)} now={now} />
                          </div>
                          {v.note ? (
                            <p className="line-clamp-2 text-2xs text-fg-secondary">{v.note}</p>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {hasMore && nextBefore !== undefined ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => loadHistory({ append: true, before: nextBefore })}
                    disabled={loadingMore}
                    className="w-full"
                  >
                    {loadingMore
                      ? t("configVersion.history.loadingMore")
                      : t("configVersion.history.loadMore")}
                  </Button>
                ) : null}
              </div>

              <div className="flex min-w-0 flex-col gap-3">
                {selectedMeta ? (
                  <div className="flex flex-col gap-2.5 rounded-lg border border-line-subtle/80 bg-inset/60 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-fg">v{selectedMeta.revision}</span>
                        <Badge tone="neutral">
                          {selectedMetaSrcKey ? t(selectedMetaSrcKey) : selectedMeta.source}
                        </Badge>
                        <span className="font-mono text-xs text-fg-tertiary">
                          {formatBytes(selectedMeta.size)}
                        </span>
                      </div>
                      {previewAvail.state === "available" ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={
                            supportsRollbackCommit ? (
                              <RotateCcw aria-hidden className="size-3.5" />
                            ) : (
                              <FileDiff aria-hidden className="size-3.5" />
                            )
                          }
                          onClick={() => startRollbackPreview(selectedMeta.revision)}
                        >
                          {supportsRollbackCommit
                            ? t("configVersion.history.previewRollback")
                            : t("configVersion.history.previewCompare")}
                        </Button>
                      ) : null}
                    </div>
                    <dl className="grid grid-cols-1 gap-1.5 text-xs narrow:grid-cols-2">
                      <div className="flex items-center gap-2">
                        <dt className="shrink-0 text-fg-tertiary">{t("configVersion.history.author")}</dt>
                        <dd className="truncate font-mono text-fg-secondary">{selectedMeta.author || "—"}</dd>
                      </div>
                      <div className="flex min-w-0 items-center gap-2">
                        <dt className="shrink-0 text-fg-tertiary">{t("configVersion.history.digest")}</dt>
                        <dd className="min-w-0">
                          <FingerprintText value={selectedMeta.sha256} compact />
                        </dd>
                      </div>
                      {selectedMeta.note ? (
                        <div className="col-span-full flex items-baseline gap-2">
                          <dt className="shrink-0 text-fg-tertiary">{t("configVersion.history.note")}</dt>
                          <dd className="text-fg-secondary">{selectedMeta.note}</dd>
                        </div>
                      ) : null}
                    </dl>
                  </div>
                ) : null}

                {snapshotLoading ? (
                  <Skeleton className="h-64 w-full rounded-lg" label={t("common.loading")} />
                ) : snapshotError ? (
                  <ErrorCallout
                    error={snapshotError}
                    onRetry={() => {
                      setSnapshotError(null);
                      if (selectedRevision !== null) {
                        const rev = selectedRevision;
                        setSelectedRevision(null);
                        queueMicrotask(() => setSelectedRevision(rev));
                      }
                    }}
                  />
                ) : activeSnapshot ? (
                  activeSnapshot.text ? (
                    <pre
                      aria-label={t("configVersion.history.snapshotLabel")}
                      className="max-h-[26rem] overflow-auto overscroll-contain rounded-lg border border-line-subtle bg-inset py-3 font-mono text-xs leading-5 text-fg-secondary"
                    >
                      {activeSnapshot.text.split("\n").map((line, idx) => (
                        <div key={idx} className="flex gap-3 px-3">
                          <span aria-hidden className="w-7 shrink-0 select-none text-right tabular-nums text-fg-disabled">
                            {idx + 1}
                          </span>
                          <span className="whitespace-pre">{line || " "}</span>
                        </div>
                      ))}
                    </pre>
                  ) : (
                    <p className="rounded-lg border border-line-subtle bg-inset/50 p-4 text-sm text-fg-tertiary">
                      {t("configVersion.history.snapshotEmpty")}
                    </p>
                  )
                ) : null}
              </div>
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}
