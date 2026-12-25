import { useState } from "react";
import { clsx } from "clsx";
import { Download, FileDiff, FilePen, History, Lock, RotateCcw, TriangleAlert } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { AdminOnly } from "../../access/ui";
import { describeCause, useAvailability } from "../../access";
import { ScrollRegion } from "../../layout/ScrollRegion";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Skeleton } from "../../primitive/loading";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../components/composite/ActionButton";
import { HostCapabilityNotice } from "../../components/composite/HostCapabilityNotice";
import { ErrorCallout } from "../../components/composite/ErrorCallout";
import { InlineError } from "../../components/composite/InlineError";
import { Time } from "../../components/composite/Time";
import { useHostQuery, queryMatchers, useActionMutation, queryKeys } from "../../api";
import { useSources } from "../../app/sources-context";
import { useTargetHostCapability } from "../../app/host-capability";
import { unixSeconds, useNow } from "../../primitive/time";
import { AppLink, useCurrentHostId } from "../../routing";
import type { ComposeVersionInfo } from "../../contract/contract";
import { lineDiff, type DiffLine } from "./model";
import { useServiceDetail } from "./service-detail-context";
import { useBytes } from "./use-labels";
import { useRuntimesSource } from "../runtimes/public";

/** 正在编辑的一份：哪个文件、基于哪个版本（0 = 还没有记录过）、改成什么 */
interface Draft {
  path: string;
  base: number;
  text: string;
  note: string;
}

/**
 * compose 项目的“文件”页签：配置文件逐个切换；左边是记录下来的版本（新到旧，来源 import / set、作者、备注），
 * 右边看所选版本的原文、和上一版本逐行对比，或编辑后保存为新版本（service.compose.set，管理员、按住确认）。
 * 保存带 expect_version（这个文件现在的最新版本）：别人先保存了就是 AIR-CONFLICT，页面重读历史、保留编辑框里的改动，
 * 让人看清新版本后选择基于它保存或丢弃自己的改动。登记的项目只读（先接管）；Podman 上项目只读。
 * 机器上的文件和最新记录不同（有人在机器上改过）时提示先“从机器导入”。
 */
export function ComposeFiles() {
  const { t } = useI18n();
  const { detail } = useServiceDetail();
  const s = detail.info;
  const { services: source } = useSources();
  const history = useHostQuery((n) => queryKeys.host.services.composeHistory(n, s.name), (signal) => source.composeHistory(s.name, signal));
  const files = s.compose?.configFiles ?? [];
  const [path, setPath] = useState<string>(files[0] ?? "");
  return (
    <ScrollRegion label={t("services.tab.compose.files")} restorationId="services.tab">
      <div className="flex flex-col gap-3 p-4 narrow:gap-4 narrow:p-6">
        <FilesHeader files={files} path={path} onPick={setPath}  />
        {history.isPending ? (
          <Skeleton className="h-72 w-full" />
        ) : history.isError && history.data === undefined ? (
          <ErrorCallout error={history.error} onRetry={history.reload} />
        ) : (
          <FileWorkspace key={path} path={path} versions={(history.data ?? []).filter((v) => v.path === path)} />
        )}
      </div>
    </ScrollRegion>
  );
}

function FilesHeader({ files, path, onPick }: { files: readonly string[]; path: string; onPick: (p: string) => void }) {
  const { t } = useI18n();
  const { detail } = useServiceDetail();
  const s = detail.info;
  const { services: source } = useSources();
  const importCompose = useActionMutation({
    mutationFn: () => source.composeImport(s.name, ""),
    success: (r) => ({
      title: r.recorded.length ? t("services.compose.imported", { n: r.recorded.length }) : t("services.compose.importedNone"),
      description: r.missing.length ? t("services.compose.missing", { files: r.missing.join(", ") }) : undefined,
    }),
    invalidate: [queryMatchers.hostServiceDetail(s.name)],
  });
  const hostCap = useTargetHostCapability("docker");
  const importNow = () => importCompose.run();
  return (
    <div className="flex flex-col gap-2">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div role="tablist" aria-label={t("services.compose.files")} className="flex flex-wrap gap-1.5">
        {files.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={f === path}
            onClick={() => onPick(f)}
            className={clsx("rounded-md border px-2.5 py-1 font-mono text-xs transition-colors duration-fast", f === path ? "border-accent bg-accent-soft text-accent-fg" : "border-line-subtle text-fg-secondary hover:border-line hover:text-fg")}
          >
            {f}
          </button>
        ))}
      </div>
      <ActionButton op="service.compose.import" resource={s.name} icon={<Download aria-hidden className="size-3.5" />} blocked={hostCap.reason} question={t("services.compose.importQuestion")} onRun={() => void importNow()}>
        {t("services.compose.import")}
      </ActionButton>
    </header>
    <HostCapabilityNotice message={hostCap.hint} tone="stale" />
    </div>
  );
}

function FileWorkspace({ path, versions }: { path: string; versions: readonly ComposeVersionInfo[] }) {
  const { t } = useI18n();
  const latest = versions[0];
  const [picked, setPicked] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const shown = picked ?? latest?.version ?? 0;
  const index = versions.findIndex((v) => v.version === shown);
  const previous = index >= 0 ? versions[index + 1] : undefined;
  return (
    <div className="grid grid-cols-1 gap-3 narrow:min-h-[28rem] narrow:gap-4 wide:grid-cols-[17rem_minmax(0,1fr)]">
      <VersionList versions={versions} shown={shown} onPick={(v) => setPicked(v)} />
      {draft ? (
        <Editor path={path} draft={draft} latest={latest} onChange={setDraft} onDone={() => (setDraft(null), setPicked(null))} />
      ) : (
        <Viewer path={path} version={shown} previous={previous?.version ?? 0} isLatest={shown === (latest?.version ?? 0)} empty={!latest} onEdit={(text) => setDraft({ path, base: latest?.version ?? 0, text, note: "" })} />
      )}
      {!latest && !draft ? <p className="text-xs text-fg-tertiary wide:col-start-2">{t("services.compose.noVersions")}</p> : null}
    </div>
  );
}

/** 版本列表：时间线样式，新的在上；所选的高亮 */
function VersionList({ versions, shown, onPick }: { versions: readonly ComposeVersionInfo[]; shown: number; onPick: (v: number) => void }) {
  const { t } = useI18n();
  const now = useNow();
  return (
    <section aria-label={t("services.compose.history")} className="order-last flex min-h-0 flex-col rounded-lg border border-line-subtle bg-surface wide:order-none">
      <h3 className="type-overline flex items-center gap-2 border-b border-line-subtle px-4 py-2.5">
        <History aria-hidden className="size-3.5" />
        {t("services.compose.history")}
        <span className="ml-auto font-mono text-fg-tertiary">{versions.length}</span>
      </h3>
      {versions.length === 0 ? (
        <p className="p-4 text-xs text-fg-tertiary">{t("services.compose.noVersions")}</p>
      ) : (
        <ol className="flex max-h-64 flex-col overflow-y-auto overscroll-contain p-2 narrow:max-h-[32rem]">
          {versions.map((v, i) => (
            <li key={v.version} className="relative pl-5">
              <span aria-hidden className={clsx("absolute left-[7px] top-0 w-px bg-line-subtle", i === versions.length - 1 ? "h-4" : "h-full")} />
              <span aria-hidden className={clsx("absolute left-[3px] top-3.5 size-2.5 rounded-full border-2", v.version === shown ? "border-accent bg-accent" : "border-line-strong bg-surface")} />
              <button
                type="button"
                aria-current={v.version === shown || undefined}
                onClick={() => onPick(v.version)}
                className={clsx("w-full rounded-md px-2.5 py-2 text-left transition-colors duration-fast", v.version === shown ? "bg-accent-soft" : "hover:bg-hover")}
              >
                <span className="flex items-center gap-2">
                  <span className="font-mono text-sm text-fg">#{v.version}</span>
                  <Badge tone={v.source === "set" ? "accent" : "neutral"}>{t(v.source === "set" ? "services.compose.source.set" : "services.compose.source.import")}</Badge>
                  {i === 0 ? <Badge tone="success">{t("services.compose.latest")}</Badge> : null}
                </span>
                <span className="mt-1 block truncate text-xs text-fg-secondary">{v.note || <span className="text-fg-tertiary">{t("services.compose.noNote")}</span>}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-2xs text-fg-tertiary">
                  <span>{v.author}</span>
                  <span aria-hidden>·</span>
                  <Time ts={unixSeconds(v.created_at)} now={now} />
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** 看一个版本：原文带行号，或和上一版本的逐行对比；最新版本可以“编辑” */
function Viewer({ path, version, previous, isLatest, empty, onEdit }: { path: string; version: number; previous: number; isLatest: boolean; empty: boolean; onEdit: (text: string) => void }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { detail } = useServiceDetail();
  const s = detail.info;
  const { services: source } = useSources();
  const bytes = useBytes();
  const [diff, setDiff] = useState(false);
  const read = useAvailability("service.compose.show", s.name);
  const canRead = read.state === "available";
  const text = useHostQuery((n) => queryKeys.host.services.composeVersion(n, s.name, version), (signal) => source.composeShow(s.name, version, signal), {
    enabled: canRead && version > 0,
  });
  const before = useHostQuery((n) => queryKeys.host.services.composeVersion(n, s.name, previous), (signal) => source.composeShow(s.name, previous, signal), {
    enabled: canRead && diff && previous > 0,
  });
  const machine = useHostQuery((n) => queryKeys.host.services.composeFiles(n, s.name), (signal) => source.composeFiles(s.name, signal), {
    enabled: canRead,
  });
  const current = text.data;
  const onMachine = machine.data?.files.find((f) => f.path === path) ?? null;
  const drifted = Boolean(current && isLatest && onMachine && onMachine.sha256 !== current.sha256);
  const lock = useEditLock();
  const startText = empty ? (onMachine?.text ?? "") : (current?.text ?? "");
  if (read.state === "unavailable") return <p className="text-sm text-fg-tertiary">{describeCause(read.cause, i18n)}</p>;
  return (
    <section aria-label={t("services.compose.viewer")} className="flex min-w-0 flex-col gap-3">
      <header className="flex flex-wrap items-center gap-2">
        <h3 className="min-w-0 truncate font-mono text-sm text-fg">{path}</h3>
        {current ? <span className="font-mono text-2xs text-fg-tertiary">#{current.version} · {bytes(current.size)} · {current.sha256.slice(0, 12)}</span> : null}
        <span className="ml-auto flex items-center gap-1.5">
          {previous ? (
            <Button size="sm" variant={diff ? "primary" : "secondary"} icon={<FileDiff aria-hidden className="size-3.5" />} aria-pressed={diff} onClick={() => setDiff(!diff)}>
              {t("services.compose.diff", { version: previous })}
            </Button>
          ) : null}
          {isLatest ? (
            <AdminOnly op="service.compose.set" resource={s.name}>
              <Button size="sm" icon={<FilePen aria-hidden className="size-3.5" />} unavailableReason={lock ?? (drifted ? t("services.compose.driftedBlock") : undefined)} onClick={() => onEdit(startText)}>
                {t("services.compose.edit")}
              </Button>
            </AdminOnly>
          ) : null}
        </span>
      </header>
      {lock ? <ReadOnlyNote /> : null}
      {drifted ? (
        <p role="status" className="flex items-start gap-2 rounded-md border border-state-warning/40 bg-state-warning-soft px-3 py-2 text-sm text-state-warning">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t("services.compose.drifted")}
        </p>
      ) : null}
      {!version ? (
        onMachine ? <CodeView text={onMachine.text} /> : <Skeleton className="h-64 w-full" />
      ) : !current ? (
        text.isError ? <ErrorCallout error={text.error} onRetry={text.reload} /> : <Skeleton className="h-64 w-full" />
      ) : diff && previous ? (
        before.data ? <DiffView lines={lineDiff(before.data.text ?? "", current.text)} /> : <Skeleton className="h-64 w-full" />
      ) : (
        <CodeView text={current.text} />
      )}
    </section>
  );
}

/** 不能编辑的原因：登记的项目只读（先接管）；Podman 的 compose 项目只读 */
function useEditLock(): string | undefined {
  const { t } = useI18n();
  const { detail } = useServiceDetail();
  const runtimes = useRuntimesSource();
  const probe = useHostQuery((n) => queryKeys.host.runtimes.list(n), (signal) => runtimes.list(signal));
  if (detail.info.origin === "registered") return t("services.compose.registered");
  if (probe.data?.docker?.flavor === "podman") return t("services.compose.podman");
  return undefined;
}

function ReadOnlyNote() {
  const { t } = useI18n();
  const hostId = useCurrentHostId();
  const { detail } = useServiceDetail();
  const s = detail.info;
  if (s.origin !== "registered") return null;
  return (
    <p className="flex flex-wrap items-center gap-2 rounded-md border border-line-subtle bg-inset px-3 py-2 text-xs text-fg-secondary">
      <Lock aria-hidden className="size-3.5 text-fg-tertiary" />
      {t("services.compose.registered")}
      <AppLink to="/hosts/$hostId/services/adopt" params={{ hostId }} search={{ source: "compose", ref: s.ref.project }} className="text-accent-fg hover:underline">
        {t("services.compose.adopt")}
      </AppLink>
    </p>
  );
}

/** 编辑器：基于 draft.base 版本；保存前要和最新版本不同；冲突时重读历史并保留改动 */
function Editor({ path, draft, latest, onChange, onDone }: { path: string; draft: Draft; latest: ComposeVersionInfo | undefined; onChange: (d: Draft) => void; onDone: () => void }) {
  const { t } = useI18n();
  const { detail } = useServiceDetail();
  const s = detail.info;
  const { services: source } = useSources();
  const [error, setError] = useState<unknown>(null);
  const latestVersion = latest?.version ?? 0;
  const setHostCap = useTargetHostCapability(s.runtime);
  const base = useHostQuery((n) => queryKeys.host.services.composeVersion(n, s.name, draft.base), (signal) => source.composeShow(s.name, draft.base, signal), {
    enabled: draft.base > 0,
  });
  const baseText = base.data?.text;
  const moved = latestVersion !== draft.base;
  const same = baseText !== undefined && baseText === draft.text;
  const lines = draft.text.split("\n").length;
  const saveCompose = useActionMutation({
    mutationFn: () => source.composeSet({ name: s.name, path, text: draft.text, expect_version: draft.base, ...(draft.note.trim() ? { note: draft.note.trim() } : {}) }),
    success: () => ({ title: t("services.compose.saved", { path }), description: t("services.compose.savedHint") }),
    errorToast: false,
    invalidate: [queryMatchers.hostServiceDetail(s.name)],
    onSuccess: () => onDone(),
    onError: (err) => {
      setError(err.cause);
    },
    // 版本冲突：别人先保存了，重读该服务的 compose 历史以拿到最新版本
    invalidateOnError: (err) => (err.code === "AIR-CONFLICT" ? [queryMatchers.hostServiceDetail(s.name)] : undefined),
  });
  const save = () => {
    setError(null);
    return saveCompose.run();
  };
  return (
    <section aria-label={t("services.compose.editor")} className="flex min-w-0 flex-col gap-3">
      <header className="flex flex-wrap items-center gap-2">
        <h3 className="min-w-0 truncate font-mono text-sm text-fg">{path}</h3>
        <Badge tone="accent">{draft.base ? t("services.compose.basedOn", { version: draft.base }) : t("services.compose.firstVersion")}</Badge>
        <span className="font-mono text-2xs text-fg-tertiary">{t("services.compose.lines", { n: lines })}</span>
      </header>
      {moved ? (
        <div role="alert" className="flex flex-col gap-2 rounded-md border border-state-warning/40 bg-state-warning-soft px-3 py-2.5 text-sm text-state-warning">
          <p className="flex items-start gap-2">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t("services.compose.moved", { version: latestVersion, author: latest?.author ?? "" })}
          </p>
          <span className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => onChange({ ...draft, base: latestVersion })}>
              {t("services.compose.keepMine", { version: latestVersion })}
            </Button>
            <LatestReset version={latestVersion} onText={(text) => onChange({ ...draft, base: latestVersion, text })} />
          </span>
        </div>
      ) : null}
      <label className="sr-only" htmlFor="compose-editor">
        {t("services.compose.editor")}
      </label>
      <textarea
        id="compose-editor"
        value={draft.text}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        onChange={(e) => onChange({ ...draft, text: e.target.value })}
        className="min-h-[24rem] w-full resize-y rounded-lg border border-line bg-inset p-4 font-mono text-xs leading-5 text-fg outline-none focus-visible:border-(--color-focus) focus-visible:shadow-[0_0_0_3px_var(--color-accent-tint)]"
      />
      <TextField label={t("services.compose.note")} optional maxLength={200} autoComplete="off" value={draft.note} onChange={(e) => onChange({ ...draft, note: e.target.value })} />
      {error ? <InlineError error={error} /> : null}
      <footer className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          {t("common.cancel")}
        </Button>
        <ActionButton op="service.compose.set" resource={s.name} subject={path.split("/").pop()} variant="primary" blocked={setHostCap.reason ?? (moved ? t("services.compose.resolveFirst") : same ? t("services.compose.unchanged") : undefined)} onRun={() => void save()}>
          {t("services.compose.save")}
        </ActionButton>
      </footer>
      <p className="text-2xs text-fg-tertiary">{t("services.compose.savedHint")}</p>
    </section>
  );
}

/** 冲突后“丢弃我的改动”：读最新版本的原文，编辑框从它重新开始 */
function LatestReset({ version, onText }: { version: number; onText: (text: string) => void }) {
  const { t } = useI18n();
  const { detail } = useServiceDetail();
  const { services: source } = useSources();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      variant="ghost"
      loading={busy}
      icon={<RotateCcw aria-hidden className="size-3.5" />}
      onClick={() => {
        setBusy(true);
        void source
          .composeShow(detail.info.name, version)
          .then((v) => onText(v.text))
          .finally(() => setBusy(false));
      }}
    >
      {t("services.compose.discardMine", { version })}
    </Button>
  );
}

function CodeView({ text }: { text: string }) {
  return (
    <pre className="max-h-[36rem] overflow-auto overscroll-contain rounded-lg border border-line-subtle bg-inset py-3 font-mono text-xs leading-5">
      {text.split("\n").map((line, i) => (
        <div key={i} className="flex gap-4 px-4">
          <span className="w-8 shrink-0 select-none text-right text-fg-disabled">{i + 1}</span>
          <YamlLine line={line} />
        </div>
      ))}
    </pre>
  );
}

function DiffView({ lines }: { lines: readonly DiffLine[] }) {
  const { t } = useI18n();
  const added = lines.filter((l) => l.kind === "add").length;
  const removed = lines.filter((l) => l.kind === "del").length;
  return (
    <div className="flex flex-col gap-2">
      <p className="flex gap-3 font-mono text-xs">
        <span className="text-state-success">+{added}</span>
        <span className="text-state-danger">−{removed}</span>
        {added + removed === 0 ? <span className="text-fg-tertiary">{t("services.compose.noDiff")}</span> : null}
      </p>
      <pre aria-label={t("services.compose.diffView")} className="max-h-[36rem] overflow-auto overscroll-contain rounded-lg border border-line-subtle bg-inset py-3 font-mono text-xs leading-5">
        {lines.map((l, i) => (
          <div key={i} className={clsx("flex gap-3 px-4", l.kind === "add" ? "bg-state-success-soft text-state-success" : l.kind === "del" ? "bg-state-danger-soft text-state-danger" : "text-fg-secondary")}>
            <span aria-hidden className="w-3 shrink-0 select-none">{l.kind === "add" ? "+" : l.kind === "del" ? "−" : " "}</span>
            <span className="sr-only">{l.kind === "add" ? t("services.compose.added") : l.kind === "del" ? t("services.compose.removed") : ""}</span>
            <span className="whitespace-pre">{l.text || " "}</span>
          </div>
        ))}
      </pre>
    </div>
  );
}

/** YAML 一行：注释、键、值分别着色（只做显示，不解析） */
function YamlLine({ line }: { line: string }) {
  if (/^\s*#/.test(line)) return <span className="italic text-fg-tertiary">{line}</span>;
  const m = /^(\s*-?\s*)([A-Za-z0-9_.-]+)(:)(.*)$/.exec(line);
  if (m)
    return (
      <span className="whitespace-pre">
        <span>{m[1]}</span>
        <span className="text-accent-fg">{m[2]}</span>
        <span className="text-fg-tertiary">{m[3]}</span>
        <span className="text-fg-secondary">{m[4]}</span>
      </span>
    );
  return <span className="whitespace-pre text-fg-secondary">{line || " "}</span>;
}
