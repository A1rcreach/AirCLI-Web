import { useState } from "react";
import { FolderTree, Lock, Plus, RotateCcw, Star, Trash2 } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { ListField } from "../../components/base/ListField";
import { Select } from "../../components/base/Select";
import { Switch } from "../../components/base/Switch";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../components/composite/ActionButton";
import { ResourceView } from "../../components/composite/ResourceView";
import { useHostQuery, queryKeys, queryMatchers, useActionMutation } from "../../api";
import { useSources } from "../../app/sources-context";
import { MAX_ROOTS, ROOT_MODES, ROOT_PATTERNS, draftOf, installRoot, newRootDraft, rootOfDraft, rootProblem, type RootDraft, type ServiceRoot } from "./roots";

/** 编辑中的一行：草稿、它是不是内建根、是不是默认根 */
interface Row {
  id: number;
  draft: RootDraft;
  builtin: boolean;
  default: boolean;
}

const rowsOf = (roots: readonly ServiceRoot[]): Row[] => roots.map((r, i) => ({ id: i, draft: draftOf(r), builtin: r.builtin, default: r.default }));

/**
 * 服务根（service.discovery.config）：内建根只读（只能改默认监控与忽略模式，不能删）；其余根可以增删改：
 * 名字、模式（managed 在安装根下、可以建服务；watch 在别处、只扫描）、布局（{service} 或带一到两层 {group}）、默认监控与忽略模式。
 * 默认根（不写 home 的服务落在这里）恰好一个，可以把任何受管根设为默认；默认根不能删、不能改成观察根，要先把别的根设为默认。
 * 整体保存一次（替换全部），保存前即时校验（以服务端为准）；下次扫描按新的根归属。
 */
export function RootsView({ onSaved }: { onSaved: () => void }) {
  const source = useSources().monitor;
  const roots = useHostQuery((n) => queryKeys.host.monitoring.roots(n), (signal) => source.roots(signal));
  return <ResourceView resource={roots}>{(data) => <RootsEditor key={JSON.stringify(data)} roots={data} onSaved={onSaved} />}</ResourceView>;
}

function RootsEditor({ roots, onSaved }: { roots: readonly ServiceRoot[]; onSaved: () => void }) {
  const { t } = useI18n();
  const source = useSources().monitor;
  const saveRoots = useActionMutation({
    mutationFn: () => source.setRoots(next),
    success: () => t("monitor.roots.saved"),
    invalidate: [queryMatchers.hostMonitoring],
    onSuccess: () => onSaved(),
  });
  const [rows, setRows] = useState<Row[]>(() => rowsOf(roots));
  const [nextId, setNextId] = useState(roots.length);
  const base = installRoot(roots);
  const next = rows.map((r) => rootOfDraft(r.draft, base, r));
  const problems = rows.map((r, i) => (r.builtin ? null : rootProblem(r.draft, next.filter((_, j) => j !== i), base, r.default)));
  const changed = JSON.stringify(next) !== JSON.stringify(roots);
  const firstProblem = problems.find(Boolean);
  const blocked = !changed ? t("monitor.roots.unchanged") : firstProblem ? t(("monitor.roots.problem." + firstProblem) as MessageKey) : undefined;
  const patch = (id: number, p: Partial<RootDraft>) => setRows((all) => all.map((r) => (r.id === id ? { ...r, draft: { ...r.draft, ...p } } : r)));
  const add = () => {
    setRows((all) => [...all, { id: nextId, draft: newRootDraft(), builtin: false, default: false }]);
    setNextId((n) => n + 1);
  };
  const makeDefault = (id: number) => setRows((all) => all.map((r) => ({ ...r, default: r.id === id })));
  const save = async () => {
    await saveRoots.run();
  };
  return (
    <section aria-label={t("monitor.view.roots")} className="flex flex-col gap-4">
      <p className="max-w-3xl text-sm text-fg-tertiary">{t("monitor.roots.desc", { root: base || "—" })}</p>
      <ul className="flex flex-col gap-3">
        {rows.map((r, i) => (
          <li key={r.id}>
            <RootCard row={r} root={next[i] ?? rootOfDraft(r.draft, base, r)} problem={problems[i] ?? null} onPatch={(p) => patch(r.id, p)} onDefault={() => makeDefault(r.id)} onRemove={() => setRows((all) => all.filter((x) => x.id !== r.id))} />
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button icon={<Plus aria-hidden className="size-3.5" />} unavailableReason={rows.length >= MAX_ROOTS ? t("monitor.roots.tooMany", { n: MAX_ROOTS }) : undefined} onClick={add}>
          {t("monitor.roots.add")}
        </Button>
        <div className="flex items-center gap-2">
          {changed ? (
            <Button variant="ghost" icon={<RotateCcw aria-hidden className="size-3.5" />} onClick={() => setRows(rowsOf(roots))}>
              {t("monitor.roots.reset")}
            </Button>
          ) : null}
          <ActionButton op="service.discovery.config.set" variant="primary" question={t("monitor.roots.question")} onRun={() => void save()} blocked={blocked}>
            {t("monitor.roots.save")}
          </ActionButton>
        </div>
      </div>
    </section>
  );
}

function RootCard({ row, root, problem, onPatch, onDefault, onRemove }: { row: Row; root: ServiceRoot; problem: string | null; onPatch: (p: Partial<RootDraft>) => void; onDefault: () => void; onRemove: () => void }) {
  const { t } = useI18n();
  const d = row.draft;
  const label = d.name || t("monitor.roots.unnamed");
  return (
    <article aria-label={label} className="rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) p-4 shadow-(--card-shadow)">
      <header className="flex flex-wrap items-center gap-2">
        <FolderTree aria-hidden className="size-4 text-accent-fg" />
        <span className="font-mono text-sm font-medium text-fg">{label}</span>
        {row.builtin ? (
          <Badge tone="accent">
            <Lock aria-hidden className="size-3" />
            {t("monitor.roots.builtin")}
          </Badge>
        ) : null}
        {row.default ? (
          <Badge tone="success">
            <Star aria-hidden className="size-3" />
            {t("monitor.roots.default")}
          </Badge>
        ) : null}
        <Badge tone={d.mode === "managed" ? "success" : "info"}>{t(("monitor.roots.mode." + d.mode) as MessageKey)}</Badge>
        <span className="font-mono text-2xs text-fg-tertiary">{d.pattern}</span>
        <span className="ml-auto flex flex-wrap items-center gap-1">
          {row.default || d.mode !== "managed" ? null : (
            <Button variant="ghost" size="sm" icon={<Star aria-hidden className="size-3.5" />} onClick={onDefault}>
              {t("monitor.roots.makeDefault")}
            </Button>
          )}
          {row.builtin ? null : (
            <Button variant="ghost" size="sm" icon={<Trash2 aria-hidden className="size-3.5" />} unavailableReason={row.default ? t("monitor.roots.defaultKept") : undefined} onClick={onRemove}>
              {t("monitor.roots.remove")}
            </Button>
          )}
        </span>
      </header>
      <p className="mt-1 break-all font-mono text-xs text-fg-secondary">{root.path || "—"}</p>
      {row.builtin ? <p className="mt-1 text-xs text-fg-tertiary">{t("monitor.roots.builtinHint")}</p> : (
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField label={t("monitor.roots.name")} mono spellCheck={false} autoComplete="off" value={d.name} onChange={(e) => onPatch({ name: e.target.value.trim() })} error={problem === "name" || problem === "taken" ? t(("monitor.roots.problem." + problem) as MessageKey) : undefined} />
          <Select label={t("monitor.roots.modeLabel")} value={d.mode} onValueChange={(v) => onPatch({ mode: v === "watch" ? "watch" : "managed" })} options={ROOT_MODES.map((m) => ({ value: m, label: t(("monitor.roots.mode." + m) as MessageKey) }))} description={t(("monitor.roots.mode." + d.mode + ".desc") as MessageKey)} error={problem === "defaultWatch" ? t("monitor.roots.problem.defaultWatch") : undefined} />
          <Select label={t("monitor.roots.pattern")} value={d.pattern} onValueChange={(v) => onPatch({ pattern: ROOT_PATTERNS.find((p) => p === v) ?? "{service}" })} options={ROOT_PATTERNS.map((p) => ({ value: p, label: p }))} description={t("monitor.roots.patternHint")} />
          {d.mode === "watch" ? (
            <TextField label={t("monitor.roots.path")} mono spellCheck={false} autoComplete="off" placeholder="/srv/apps" value={d.path} onChange={(e) => onPatch({ path: e.target.value.trim() })} error={problem && ["path", "overlap", "airctl"].includes(problem) ? t(("monitor.roots.problem." + problem) as MessageKey) : undefined} />
          ) : (
            <TextField label={t("monitor.roots.path")} mono readOnly value={root.path} description={t("monitor.roots.managedPath")} error={problem && ["path", "overlap", "airctl"].includes(problem) ? t(("monitor.roots.problem." + problem) as MessageKey) : undefined} />
          )}
        </div>
      )}
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Switch label={t("monitor.roots.monitorDefault")} description={t("monitor.roots.monitorDefaultHint")} checked={d.monitorDefault} onCheckedChange={(on) => onPatch({ monitorDefault: on })} />
        <ListField label={t("monitor.roots.ignore")} description={t("monitor.roots.ignoreHint")} mono placeholder="*.bak" value={d.ignore} onChange={(ignore) => onPatch({ ignore })} error={problem === "ignore" ? t("monitor.roots.problem.ignore") : undefined} />
      </div>
    </article>
  );
}
