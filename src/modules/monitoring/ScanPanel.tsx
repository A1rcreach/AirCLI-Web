import { useState } from "react";
import { ScanSearch } from "lucide-react";
import { runtimes } from "../../contract/contract";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { Checkbox } from "../../components/base/Checkbox";
import { TextField } from "../../components/base/TextField";
import { Segmented } from "../../components/base/Segmented";
import { ActionButton } from "../../components/composite/ActionButton";
import { useSources } from "../../app/sources-context";
import { queryMatchers, useActionMutation } from "../../api";
import { SCAN_KINDS, scanScopeOf, scopeProblem, type ScanKind } from "./model";
import type { ServiceRoot } from "./roots";

const RUNTIME_KINDS = runtimes.map((r) => r.kind);

/**
 * 按范围扫描（service.monitor.scan）：发现是平台全局的，与服务根解耦；范围只决定这一次扫哪里。
 * 受管根（默认，与页头的“立即扫描”相同）、全部（完整扫描：所有根与运行时，唯一能让“不见了”关闭发现的一种）、
 * 自定义（指定根——任何模式、只列哪些运行时的对象、只扫一条绝对路径所在的线）。运行时列表来自契约的运行时描述表。
 */
export function ScanPanel({ roots, onDone }: { roots: readonly ServiceRoot[]; onDone: () => void }) {
  const { t } = useI18n();
  const source = useSources().monitor;
  const scanScope = useActionMutation({
    mutationFn: () => source.scan(scope),
    success: () => t("monitor.scanDone"),
    invalidate: [queryMatchers.hostMonitoring],
    onSuccess: () => onDone(),
  });
  const [kind, setKind] = useState<ScanKind>("managed");
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [kinds, setKinds] = useState<readonly string[]>([]);
  const [path, setPath] = useState("");
  const scope = scanScopeOf(kind, { roots: picked, runtimes: kinds, path });
  const problem = scopeProblem(kind, scope);
  const toggle = (list: readonly string[], v: string, on: boolean) => (on ? [...list, v] : list.filter((x) => x !== v));
  const scan = async () => {
    await scanScope.run();
  };
  return (
    <section aria-label={t("monitor.scope.title")} className="mt-8 rounded-lg border border-line-subtle bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="type-label text-fg">{t("monitor.scope.title")}</p>
          <p className="mt-1 max-w-2xl text-xs text-fg-tertiary">{t("monitor.scope.desc")}</p>
        </div>
        <Segmented label={t("monitor.scope.kind")} value={kind} onValueChange={setKind} options={SCAN_KINDS.map((k) => ({ value: k, label: t(("monitor.scope." + k) as MessageKey) }))} />
      </div>
      <p className="mt-2 text-xs text-fg-secondary">{t(("monitor.scope." + kind + ".desc") as MessageKey)}</p>
      {kind === "custom" ? (
        <div className="mt-3 grid grid-cols-1 gap-4 compact:grid-cols-2">
          <fieldset className="flex flex-col gap-1">
            <legend className="type-label mb-1 text-fg-secondary">{t("monitor.scope.roots")}</legend>
            {roots.map((r) => (
              <Checkbox key={r.name} label={<span className="font-mono">{r.name}</span>} description={t(("monitor.roots.mode." + (r.mode === "watch" ? "watch" : "managed")) as MessageKey) + " · " + r.path} checked={picked.includes(r.name)} onCheckedChange={(on) => setPicked(toggle(picked, r.name, on))} />
            ))}
          </fieldset>
          <div className="flex flex-col gap-3">
            <fieldset className="flex flex-col gap-1">
              <legend className="type-label mb-1 text-fg-secondary">{t("monitor.scope.runtimes")}</legend>
              {RUNTIME_KINDS.map((k) => (
                <Checkbox key={k} label={<span className="font-mono">{k}</span>} checked={kinds.includes(k)} onCheckedChange={(on) => setKinds(toggle(kinds, k, on))} />
              ))}
              <span className="px-2 text-xs text-fg-tertiary">{t("monitor.scope.runtimesHint")}</span>
            </fieldset>
            <TextField label={t("monitor.scope.path")} mono optional spellCheck={false} autoComplete="off" placeholder="/srv/apps" value={path} onChange={(e) => setPath(e.target.value.trim())} description={t("monitor.scope.pathHint")} error={problem === "path" ? t("monitor.scope.problem.path") : undefined} />
          </div>
        </div>
      ) : null}
      <div className="mt-3 flex justify-end">
        <ActionButton op="service.monitor.scan" variant="primary" icon={<ScanSearch aria-hidden className="size-3.5" />} question={t(("monitor.scope." + kind + ".question") as MessageKey)} blocked={problem ? t(("monitor.scope.problem." + problem) as MessageKey) : undefined} onRun={() => void scan()}>
          {t("monitor.scope.run")}
        </ActionButton>
      </div>
    </section>
  );
}
