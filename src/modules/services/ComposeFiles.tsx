import { useRef, useState } from "react";
import { clsx } from "clsx";
import { Download, FileDiff, FilePen, Lock, TriangleAlert } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { describeCause, useAvailability } from "../../access";
import { ScrollRegion } from "../../layout/ScrollRegion";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Skeleton } from "../../components/base/Skeleton";
import { ActionButton } from "../../domain-ui/composite/ActionButton";
import { HostCapabilityNotice } from "../../components/composite/HostCapabilityNotice";
import { ErrorCallout } from "../../domain-ui/composite/ErrorCallout";
import { InlineError } from "../../domain-ui/composite/InlineError";
import { Time } from "../../domain-ui/composite/Time";
import {
  ConfigPreviewDrawer,
  ConfigVersionTimeline,
  type ConfigHistorySource,
  type ConfigPreviewAdapter,
  type ConfigPreviewRequest,
} from "../../domain-ui/config-version";
import { Segmented } from "../../components/base/Segmented";
import { useHostQuery, queryMatchers, useActionMutation, queryKeys } from "../../api";
import { useSources } from "../../ports";
import { useTargetHostCapability } from "../../ports";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { AppLink, useCurrentHostId } from "../../navigation";
import type { ConfigVersionInfo } from "../../contract/contract";
import { useServiceDetail } from "./service-detail-context";
import { useBytes } from "./use-labels";
import { useRuntimesSource } from "../runtimes/public";

/** 正在编辑的一份：哪个文件、改动后的文本 */
interface Draft {
  path: string;
  text: string;
}

/**
 * compose 项目的“文件”页签：
 * - 顶部切换项目内各 compose 文件、导入机器现行文件、以「文件 / 变更历史」切换查看内嵌变更历史时间线；
 * - 所有写入（编辑保存与回滚至历史版本）严格经 service.compose.preview 差量预演后，透传乐观锁参数提交 service.compose.set。
 */
export function ComposeFiles() {
  const i18n = useI18n();
  const { t } = i18n;
  const { detail } = useServiceDetail();
  const a = useAvailability("service.compose.history", detail.info.name);
  const filesAvail = useAvailability("service.ext.docker.compose.files", detail.info.name);
  if (a.state === "unavailable") {
    return (
      <ScrollRegion label={t("services.tab.compose.files")} restorationId="services.tab">
        <div className="p-4 narrow:p-6">
          <p className="text-sm text-fg-tertiary">{describeCause(a.cause, i18n)}</p>
        </div>
      </ScrollRegion>
    );
  }
  if (a.state === "pending") return null;
  return <ComposeFilesBody canReadFiles={filesAvail.state === "available"} />;
}

function ComposeFilesBody({ canReadFiles }: { canReadFiles: boolean }) {
  const { t } = useI18n();
  const { detail } = useServiceDetail();
  const hostId = useCurrentHostId();
  const name = detail.info.name;
  const registered = detail.info.origin === "registered";
  const { services: source } = useSources();
  const runtimes = useRuntimesSource();
  const runtimeList = useHostQuery((n) => queryKeys.host.runtimes.list(n), (signal) => runtimes.list(signal));
  const isPodman = runtimeList.data?.docker?.flavor === "podman";
  const setAvail = useAvailability("service.compose.set", name);
  const hostCap = useTargetHostCapability("docker");
  const now = useNow(30_000);
  const bytes = useBytes();

  const history = useHostQuery(
    (n) => queryKeys.host.services.composeHistory(n, name),
    (signal) => source.composeHistory(name, undefined, signal),
  );
  const machine = useHostQuery(
    (n) => queryKeys.host.services.composeFiles(n, name),
    (signal) => source.composeFiles(name, signal),
    { enabled: canReadFiles },
  );

  const [pickedPath, setPickedPath] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pane, setPane] = useState<"files" | "history">("files");
  const [previewRequest, setPreviewRequest] = useState<ConfigPreviewRequest | null>(null);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const rollbackTextCacheRef = useRef<Map<string, string>>(new Map());

  const saveCompose = useActionMutation({
    mutationFn: (params: Parameters<typeof source.composeSet>[0]) => source.composeSet(params),
    errorToast: false,
    invalidate: [queryMatchers.hostServiceDetail(name)],
  });

  const importFiles = useActionMutation({
    mutationFn: () => source.composeImport(name, ""),
    success: (r) =>
      r.recorded.length
        ? t("services.compose.imported", { n: String(r.recorded.length) })
        : t("services.compose.importedNone"),
    invalidate: [queryMatchers.hostServiceDetail(name)],
  });

  const allVersions: readonly ConfigVersionInfo[] = history.data?.versions ?? [];
  const paths = Array.from(
    new Set([
      ...(detail.info.compose?.configFiles ?? []),
      ...(machine.data?.files.map((f) => f.path) ?? []),
      ...allVersions.map((v) => v.path ?? "").filter(Boolean),
    ]),
  );
  const path = pickedPath && paths.includes(pickedPath) ? pickedPath : (paths[0] ?? "");
  const forFile = allVersions.filter((v) => !v.path || v.path === path);
  const latest = forFile[0] ?? null;

  const latestSnapshot = useHostQuery(
    (n) => queryKeys.host.services.composeVersion(n, name, latest?.revision ?? 0),
    (signal) => source.composeShow(name, latest?.revision, signal),
    { enabled: latest !== null },
  );

  const machineFile = machine.data?.files.find((f) => f.path === path);
  const drifted = Boolean(machineFile && latest && machineFile.sha256 !== latest.sha256);
  const unrecorded = Boolean(machineFile && !latest);
  const editing = draft?.path === path ? draft : null;

  const readOnlyReason = registered
    ? t("services.compose.registered")
    : isPodman
      ? t("services.compose.podman")
      : drifted
        ? t("services.compose.driftedBlock")
        : undefined;

  const startEdit = () => {
    const baseText = latestSnapshot.data?.text ?? machineFile?.text ?? "";
    setDraft({ path, text: baseText });
  };

  const scopeKey = (hostId ?? "local") + ":compose:" + name + ":" + path;
  const rollbackCacheKey = (revision: number) => (hostId ?? "local") + ":" + name + ":" + path + ":" + revision;

  const historySource: ConfigHistorySource = {
    domain: "compose",
    targetLabel: name,
    path,
    scopeKey,
    resource: name,
    historyOp: "service.compose.history",
    rollbackOp: "service.compose.set",
    rollbackReadOnlyReason: readOnlyReason,
    fetchHistory: (params, signal) =>
      source.composeHistory(name, { ...params, path: path || undefined }, signal),
    fetchVersion: (revision, signal) => source.composeShow(name, revision, signal),
    onRequestRollback: (revision) => setPreviewRequest({ kind: "rollback", revision }),
  };

  const previewAdapter: ConfigPreviewAdapter = {
    domain: "compose",
    targetLabel: name,
    path,
    scopeKey,
    resource: name,
    previewOp: "service.compose.preview",
    writeOp: "service.compose.set",
    rollbackOp: "service.compose.set",
    readOnlyReason,
    async fetchPreview(req, signal) {
      if (req.kind === "rollback") {
        const snap = await source.composeShow(name, req.revision, signal);
        rollbackTextCacheRef.current.set(rollbackCacheKey(req.revision), snap.text);
        return source.composePreview({ name, path, text: snap.text }, signal);
      }
      return source.composePreview({ name, path, text: editing?.text ?? "" }, signal);
    },
    async commit(req, plan, note) {
      let text = editing?.text ?? "";
      if (req.kind === "rollback") {
        const cached = rollbackTextCacheRef.current.get(rollbackCacheKey(req.revision));
        if (cached !== undefined) text = cached;
        else text = (await source.composeShow(name, req.revision)).text;
      }
      await saveCompose.runAsync({
        name,
        path,
        text,
        expect_revision: plan.expected_revision,
        expect_sha256: plan.expected_sha256,
        note: note || undefined,
      });
      setDraft(null);
    },
  };

  const displayedText = latestSnapshot.data?.text ?? machineFile?.text ?? "";

  return (
    <ScrollRegion label={t("services.tab.compose.files")} restorationId="services.tab">
      <div className="flex flex-col gap-4 p-4 narrow:p-6">
        {history.isError ? <ErrorCallout error={history.error} onRetry={history.reload} /> : null}
        {importFiles.error ? <InlineError error={importFiles.error} /> : null}

        {/* 文件切换与导入操作条 */}
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div role="tablist" aria-label={t("services.compose.files")} className="flex flex-wrap gap-1">
            {paths.map((p) => {
              const base = p.split("/").pop() || p;
              const active = p === path;
              return (
                <button
                  key={p}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  title={p}
                  onClick={() => {
                    setPickedPath(p);
                    setDraft(null);
                  }}
                  className={clsx(
                    "rounded-md border px-2.5 py-1 font-mono text-xs transition-colors duration-fast",
                    active
                      ? "border-line-strong bg-raised text-fg"
                      : "border-transparent text-fg-tertiary hover:bg-hover hover:text-fg",
                  )}
                >
                  {base}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {path ? (
              <Segmented
                label={t("configVersion.view.switcher")}
                value={pane}
                onValueChange={setPane}
                options={[
                  { value: "files", label: t("configVersion.view.files") },
                  { value: "history", label: t("configVersion.history.title") },
                ]}
              />
            ) : null}
            <ActionButton
              op="service.compose.import"
              resource={name}
              variant="secondary"
              size="sm"
              icon={<Download aria-hidden className="size-3.5" />}
              question={t("services.compose.importQuestion")}
              onRun={() => void importFiles.run()}
            >
              {t("services.compose.import")}
            </ActionButton>
          </div>
        </header>

        {pane === "files" ? (
          <>
        <HostCapabilityNotice message={hostCap.hint} tone="stale" />
        {path ? <p className="font-mono text-2xs text-fg-tertiary">{path}</p> : null}

        {/* 漂移 / 未建档提示 */}
        {drifted || unrecorded ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-state-warning/40 bg-state-warning-soft px-3.5 py-2.5 text-xs text-state-warning">
            <span className="flex items-center gap-2">
              <TriangleAlert aria-hidden className="size-4 shrink-0" />
              {unrecorded ? t("services.compose.noVersions") : t("services.compose.drifted")}
            </span>
            <span className="font-mono text-2xs">
              {machineFile ? bytes(machineFile.text.length) : ""}
            </span>
          </div>
        ) : null}

        {/* 编辑区或当前最新原文 */}
        {editing ? (
          <section aria-label={t("services.compose.editor")} className="flex flex-col gap-3">
            <textarea
              aria-label={t("services.compose.editor")}
              value={editing.text}
              onChange={(e) => setDraft({ path: editing.path, text: e.target.value })}
              rows={20}
              spellCheck={false}
              className="w-full rounded-lg border border-line-strong bg-inset p-3.5 font-mono text-xs leading-5 text-fg outline-none focus:ring-2 focus:ring-focus"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-fg-tertiary">{t("services.compose.savedHint")}</span>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => setDraft(null)}>
                  {t("common.cancel")}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  icon={<FileDiff aria-hidden className="size-3.5" />}
                  onClick={() => setPreviewRequest({ kind: "current" })}
                >
                  {t("configVersion.entry.previewSave")}
                </Button>
              </div>
            </div>
          </section>
        ) : history.isPending || (latest && latestSnapshot.isPending) ? (
          <Skeleton className="h-72 w-full rounded-lg" label={t("common.loading")} />
        ) : (
          <section aria-label={t("services.compose.viewer")} className="flex flex-col gap-3">
            {registered ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line-subtle bg-inset px-4 py-3 text-sm text-fg-secondary">
                <span className="flex items-center gap-2">
                  <Lock aria-hidden className="size-4 shrink-0 text-fg-tertiary" />
                  {t("services.compose.registered")}
                </span>
                <AppLink
                  to="/hosts/$hostId/discovery"
                  params={{ hostId }}
                  search={{ source: "compose" }}
                  className="text-xs font-medium text-accent-fg hover:underline"
                >
                  {t("services.compose.adopt")}
                </AppLink>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-fg-tertiary">
                {latest ? (
                  <>
                    <Badge tone="neutral">v{latest.revision}</Badge>
                    <span>{latest.author || "—"}</span>
                    <Time ts={unixSeconds(latest.created_at)} now={now} />
                    <span>{bytes(latest.size)}</span>
                    {latest.note ? <span className="text-fg-secondary">{latest.note}</span> : null}
                    <span>· {t("configVersion.history.total", { total: String(forFile.length) })}</span>
                  </>
                ) : null}
              </div>
              {setAvail.state === "available" && path ? (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<FilePen aria-hidden className="size-3.5" />}
                  unavailableReason={readOnlyReason}
                  onClick={startEdit}
                >
                  {t("services.compose.edit")}
                </Button>
              ) : null}
            </div>

            {displayedText ? (
              <pre className="max-h-[36rem] overflow-auto overscroll-contain rounded-lg border border-line-subtle bg-inset py-3 font-mono text-xs leading-5">
                {displayedText.split("\n").map((line, i) => (
                  <div key={i} className="flex gap-3 px-4">
                    <span aria-hidden className="w-7 shrink-0 select-none text-right tabular-nums text-fg-disabled">
                      {i + 1}
                    </span>
                    <YamlLine line={line} />
                  </div>
                ))}
              </pre>
            ) : (
              <p className="rounded-lg border border-line-subtle bg-inset/50 p-4 text-sm text-fg-tertiary">
                {t("services.compose.noVersions")}
              </p>
            )}
          </section>
        )}

          </>
        ) : null}

        {pane === "history" && path ? <ConfigVersionTimeline source={historySource} refreshToken={historyRefresh} /> : null}

        {path ? (
          <ConfigPreviewDrawer
            open={previewRequest !== null}
            onClose={() => setPreviewRequest(null)}
            adapter={{ ...previewAdapter, onCommitted: () => { setHistoryRefresh((n) => n + 1); history.reload(); } }}
            request={previewRequest}
          />
        ) : null}
      </div>
    </ScrollRegion>
  );
}

/** YAML 一行：注释、键、值分别着色（只做显示，不解析） */
function YamlLine({ line }: { line: string }) {
  if (/^\s*#/.test(line)) return <span className="italic text-fg-tertiary">{line}</span>;
  const m = /^(\s*-?\s*)([A-Za-z0-9_.-]+)(:)(.*)$/.exec(line);
  if (m) {
    return (
      <span className="whitespace-pre">
        <span>{m[1]}</span>
        <span className="text-accent-fg">{m[2]}</span>
        <span className="text-fg-tertiary">{m[3]}</span>
        <span className="text-fg-secondary">{m[4]}</span>
      </span>
    );
  }
  return <span className="whitespace-pre text-fg-secondary">{line || " "}</span>;
}
