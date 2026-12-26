import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import { History, RotateCcw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { describeCause, useAvailability } from "../../access";
import type { ConfigVersionInfo, ConfigVersionResult } from "../../contract/contract";
import { unixSeconds, type UnixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { useNavigationKey, useShortcut } from "../../runtime/keyboard";
import { Skeleton } from "../../components/base/Skeleton";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { ErrorCallout } from "../composite/ErrorCallout";
import { FingerprintText } from "../composite/FingerprintText";
import { Time } from "../composite/Time";
import type { ConfigHistorySource } from "./types";

const HISTORY_PAGE_SIZE = 20;

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

/** 有模态浮层（预演门禁抽屉、确认框等）打开时，时间线不抢占 J/K/方向键 */
function hasOpenModal(): boolean {
  if (typeof document === "undefined") return false;
  return Boolean(document.querySelector('[role="dialog"], [role="alertdialog"]'));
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

export interface ConfigVersionTimelineProps {
  source: ConfigHistorySource;
  /** 外部数据代次：提交成功后递增，令时间线重新拉取最新版本 */
  refreshToken?: number;
  className?: string;
}

/**
 * 面向过去的只读变更历史时间线（内嵌页面流，不包抽屉、不带遮罩）。
 * 职责：分页加载版本列表、查看脱敏快照、J/K/方向键巡检，以及可选的「回滚至此版本」意图回调。
 * 零事务副作用：不发起差量预演、不收集备注、不触碰乐观锁或提交。
 * 以 scopeKey 作为会话键，作用域切换时对称重置全部内部状态。
 */
export function ConfigVersionTimeline({ source, refreshToken = 0, className }: ConfigVersionTimelineProps) {
  return (
    <ConfigVersionTimelineSession
      key={source.scopeKey}
      source={source}
      refreshToken={refreshToken}
      className={className}
    />
  );
}

function ConfigVersionTimelineSession({ source, refreshToken = 0, className }: ConfigVersionTimelineProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const now = useNow(30_000);
  const historyAvail = useAvailability(source.historyOp, source.resource);
  const rollbackAvail = useAvailability(source.rollbackOp ?? source.historyOp, source.resource);

  const [versions, setVersions] = useState<ConfigVersionInfo[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [nextBefore, setNextBefore] = useState<number | undefined>(undefined);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [historyError, setHistoryError] = useState<unknown>(null);

  const [selectedRevision, setSelectedRevision] = useState<number | null>(null);
  const [snapshot, setSnapshot] = useState<ConfigVersionResult | null>(null);
  const [snapshotError, setSnapshotError] = useState<unknown>(null);
  const [snapshotRetry, setSnapshotRetry] = useState(0);

  const sourceRef = useRef(source);
  useLayoutEffect(() => {
    sourceRef.current = source;
  });

  const historyCtrlRef = useRef<AbortController | null>(null);
  const historyGenRef = useRef(0);
  const snapshotCtrlRef = useRef<AbortController | null>(null);
  const snapshotGenRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      historyCtrlRef.current?.abort();
      snapshotCtrlRef.current?.abort();
    };
  }, []);

  const fetchHistoryAsync = useCallback(async (opts?: { append?: boolean; before?: number }) => {
    const append = opts?.append ?? false;
    historyCtrlRef.current?.abort();
    const ctrl = new AbortController();
    historyCtrlRef.current = ctrl;
    const gen = ++historyGenRef.current;
    try {
      const res = await sourceRef.current.fetchHistory(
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
      if (opts?.append) setLoadingMore(true);
      else {
        setHistoryLoading(true);
        setHistoryError(null);
      }
      void fetchHistoryAsync(opts);
    },
    [fetchHistoryAsync],
  );

  useEffect(() => {
    if (historyAvail.state !== "available") return;
    void fetchHistoryAsync();
  }, [historyAvail.state, refreshToken, fetchHistoryAsync]);

  useEffect(() => {
    if (selectedRevision === null || historyAvail.state !== "available") return;
    snapshotCtrlRef.current?.abort();
    const ctrl = new AbortController();
    snapshotCtrlRef.current = ctrl;
    const gen = ++snapshotGenRef.current;
    void sourceRef.current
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
  }, [selectedRevision, snapshotRetry, refreshToken, historyAvail.state]);

  const stepRevision = useCallback(
    (delta: 1 | -1) => {
      if (versions.length === 0 || hasOpenModal()) return;
      setSnapshotError(null);
      setSelectedRevision((cur) => {
        const idx = versions.findIndex((v) => v.revision === cur);
        const next = idx < 0 ? 0 : Math.min(versions.length - 1, Math.max(0, idx + delta));
        return versions[next]?.revision ?? cur;
      });
    },
    [versions],
  );
  const navEnabled = historyAvail.state === "available" && versions.length > 0;
  useShortcut("config-version-timeline.next", navEnabled ? "j" : null, () => stepRevision(1));
  useShortcut("config-version-timeline.prev", navEnabled ? "k" : null, () => stepRevision(-1));
  useNavigationKey((e, { inEditable }) => {
    if (!navEnabled || inEditable || hasOpenModal()) return false;
    if (e.key === "ArrowDown") {
      stepRevision(1);
      return true;
    }
    if (e.key === "ArrowUp") {
      stepRevision(-1);
      return true;
    }
    return false;
  }, navEnabled);

  const selectedMeta = versions.find((v) => v.revision === selectedRevision) ?? null;
  const activeSnapshot = snapshot && snapshot.revision === selectedRevision ? snapshot : null;
  const snapshotLoading =
    selectedRevision !== null && activeSnapshot === null && snapshotError === null && historyAvail.state === "available";

  const requestRollback = source.onRequestRollback;
  const rollbackBlockedReason =
    source.rollbackReadOnlyReason ??
    (source.rollbackOp && rollbackAvail.state === "unavailable" ? describeCause(rollbackAvail.cause, i18n) : undefined);

  return (
    <section aria-label={t("configVersion.history.title")} className={clsx("flex flex-col gap-3", className)}>
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h3 className="flex items-center gap-1.5 text-sm font-medium text-fg-secondary">
            <History aria-hidden className="size-3.5 text-fg-tertiary" />
            {t("configVersion.history.title")}
          </h3>
          <span className="font-mono text-xs text-fg-tertiary">
            {source.targetLabel}
            {source.path ? " · " + source.path : ""}
          </span>
        </div>
        {versions.length > 0 ? (
          <span className="hidden font-mono text-2xs text-fg-tertiary narrow:inline">{t("configVersion.history.kbdHint")}</span>
        ) : null}
      </header>

      {historyAvail.state === "unavailable" ? (
        <p className="rounded-lg bg-inset/60 p-4 text-sm text-fg-tertiary">{describeCause(historyAvail.cause, i18n)}</p>
      ) : historyAvail.state === "pending" || (historyLoading && versions.length === 0) ? (
        <div className="grid grid-cols-1 gap-3 narrow:grid-cols-[15rem_minmax(0,1fr)]">
          <Skeleton className="h-72 w-full rounded-lg" label={t("common.loading")} />
          <Skeleton className="h-72 w-full rounded-lg" label={t("common.loading")} />
        </div>
      ) : historyError ? (
        <ErrorCallout error={historyError} onRetry={() => loadHistory()} />
      ) : versions.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-lg bg-inset/50 px-4 py-10 text-center text-sm text-fg-tertiary">
          <History aria-hidden className="size-5" />
          <span>{t("configVersion.history.empty")}</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 narrow:grid-cols-[15.5rem_minmax(0,1fr)]">
          <TimelineList
            versions={versions}
            total={historyTotal || versions.length}
            selectedRevision={selectedRevision}
            onSelect={(rev) => {
              setSnapshotError(null);
              setSelectedRevision(rev);
            }}
            hasMore={hasMore && nextBefore !== undefined}
            loadingMore={loadingMore}
            onLoadMore={() => loadHistory({ append: true, before: nextBefore })}
            now={now}
          />
          <TimelineSnapshot
            meta={selectedMeta}
            snapshot={activeSnapshot}
            loading={snapshotLoading}
            error={snapshotError}
            onRetry={() => {
              setSnapshotError(null);
              setSnapshotRetry((n) => n + 1);
            }}
            onRequestRollback={requestRollback}
            rollbackBlockedReason={rollbackBlockedReason}
            rollbackPending={Boolean(source.rollbackOp) && rollbackAvail.state === "pending"}
          />
        </div>
      )}
    </section>
  );
}

/** 时间线列表：按版本倒序排列的不可变记录项（未来对象生命历程事件可在此并列扩展） */
function TimelineList({
  versions,
  total,
  selectedRevision,
  onSelect,
  hasMore,
  loadingMore,
  onLoadMore,
  now,
}: {
  versions: readonly ConfigVersionInfo[];
  total: number;
  selectedRevision: number | null;
  onSelect: (revision: number) => void;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  now: UnixSeconds;
}) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-2">
      <div className="text-xs text-fg-tertiary">{t("configVersion.history.total", { total: String(total) })}</div>
      <ol
        aria-label={t("configVersion.history.listLabel")}
        className="flex max-h-[32rem] flex-col gap-1 overflow-y-auto overscroll-contain pr-0.5"
      >
        {versions.map((v) => {
          const active = v.revision === selectedRevision;
          const srcKey = sourceLabelKey(v.source);
          return (
            <li key={v.revision}>
              <button
                type="button"
                aria-current={active ? "true" : undefined}
                onClick={() => onSelect(v.revision)}
                className={clsx(
                  "flex w-full flex-col gap-1 rounded-lg border px-2.5 py-2 text-left transition-colors duration-fast",
                  active
                    ? "border-accent-fg/40 bg-accent-soft/60 text-fg"
                    : "border-transparent bg-inset/40 text-fg-secondary hover:bg-hover hover:text-fg",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold tabular-nums">v{v.revision}</span>
                  <Badge tone={v.source === "rollback" ? "warning" : "neutral"}>{srcKey ? t(srcKey) : v.source}</Badge>
                </div>
                <div className="flex items-center justify-between gap-2 text-2xs text-fg-tertiary">
                  <span className="truncate">{v.author || "—"}</span>
                  <Time ts={unixSeconds(v.created_at)} now={now} />
                </div>
                {v.note ? <p className="line-clamp-2 text-2xs text-fg-secondary">{v.note}</p> : null}
              </button>
            </li>
          );
        })}
      </ol>
      {hasMore ? (
        <Button variant="secondary" size="sm" onClick={onLoadMore} disabled={loadingMore} className="w-full">
          {loadingMore ? t("configVersion.history.loadingMore") : t("configVersion.history.loadMore")}
        </Button>
      ) : null}
    </div>
  );
}

/** 快照预览区：选中版本的元信息与脱敏快照，以及可选的回滚意图触发器 */
function TimelineSnapshot({
  meta,
  snapshot,
  loading,
  error,
  onRetry,
  onRequestRollback,
  rollbackBlockedReason,
  rollbackPending,
}: {
  meta: ConfigVersionInfo | null;
  snapshot: ConfigVersionResult | null;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  onRequestRollback?: (revision: number) => void;
  rollbackBlockedReason?: string;
  rollbackPending: boolean;
}) {
  const { t } = useI18n();
  const srcKey = meta ? sourceLabelKey(meta.source) : null;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {meta ? (
        <div className="flex flex-col gap-2.5 rounded-lg bg-inset/50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-semibold text-fg">v{meta.revision}</span>
              <Badge tone="neutral">{srcKey ? t(srcKey) : meta.source}</Badge>
              <span className="font-mono text-xs text-fg-tertiary">{formatBytes(meta.size)}</span>
            </div>
            {onRequestRollback ? (
              <Button
                variant="secondary"
                size="sm"
                icon={<RotateCcw aria-hidden className="size-3.5" />}
                unavailableReason={rollbackBlockedReason}
                disabled={rollbackPending}
                onClick={() => onRequestRollback(meta.revision)}
              >
                {t("configVersion.history.rollback")}
              </Button>
            ) : null}
          </div>
          <dl className="grid grid-cols-1 gap-1.5 text-xs narrow:grid-cols-2">
            <div className="flex items-center gap-2">
              <dt className="shrink-0 text-fg-tertiary">{t("configVersion.history.author")}</dt>
              <dd className="truncate font-mono text-fg-secondary">{meta.author || "—"}</dd>
            </div>
            <div className="flex min-w-0 items-center gap-2">
              <dt className="shrink-0 text-fg-tertiary">{t("configVersion.history.digest")}</dt>
              <dd className="min-w-0">
                <FingerprintText value={meta.sha256} compact />
              </dd>
            </div>
            {meta.note ? (
              <div className="col-span-full flex items-baseline gap-2">
                <dt className="shrink-0 text-fg-tertiary">{t("configVersion.history.note")}</dt>
                <dd className="text-fg-secondary">{meta.note}</dd>
              </div>
            ) : null}
          </dl>
        </div>
      ) : null}

      {loading ? (
        <Skeleton className="h-64 w-full rounded-lg" label={t("common.loading")} />
      ) : error ? (
        <ErrorCallout error={error} onRetry={onRetry} />
      ) : snapshot ? (
        snapshot.text ? (
          <pre
            aria-label={t("configVersion.history.snapshotLabel")}
            className="max-h-[30rem] overflow-auto overscroll-contain rounded-lg border border-line-subtle bg-inset py-3 font-mono text-xs leading-5 text-fg-secondary"
          >
            {snapshot.text.split("\n").map((line, idx) => (
              <div key={idx} className="flex gap-3 px-3">
                <span aria-hidden className="w-7 shrink-0 select-none text-right tabular-nums text-fg-disabled">
                  {idx + 1}
                </span>
                <span className="whitespace-pre">{line || " "}</span>
              </div>
            ))}
          </pre>
        ) : (
          <p className="rounded-lg bg-inset/50 p-4 text-sm text-fg-tertiary">{t("configVersion.history.snapshotEmpty")}</p>
        )
      ) : null}
    </div>
  );
}
