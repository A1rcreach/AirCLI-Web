import { FolderTree } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { Select } from "../../components/base/Select";
import { Skeleton } from "../../components/base/Skeleton";
import { TextField } from "../../components/base/TextField";
import { groupDepth, managedRoots, placementProblem, serviceDir, type ServiceRoot } from "../monitoring/public";

/**
 * 服务目录放在哪：受管服务根（来自后端的根列表，默认选中后端标记的默认根）与根布局要求的分组路径（{group}/{service} 一层，{group}/{group}/{service} 两层），
 * 下面一行预览服务目录（<根路径>/<分组>/<名字>）。观察根只扫描、不能建服务，不在可选里。
 */
export function PlacementFields({ roots, name, home, group, onChange }: { roots: readonly ServiceRoot[] | null; name: string; home: string; group: string; onChange: (next: { home: string; group: string }) => void }) {
  const { t } = useI18n();
  if (!roots) return <Skeleton className="h-16 w-full" />;
  const options = managedRoots(roots);
  const root = options.find((r) => r.name === home) ?? null;
  const depth = root ? groupDepth(root.pattern) : 0;
  const problem = placementProblem(roots, home, group);
  // 看不到根列表的人只有“默认根”占位（没有名字）：只读显示，不写 home，由后端放进默认根
  const unnamed = options.length === 1 && !options[0]?.name;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {unnamed ? (
          <TextField label={t("services.placement.root")} readOnly value={t("services.placement.defaultRoot")} description={t("services.placement.defaultOnly")} />
        ) : (
        <Select
          label={t("services.placement.root")}
          value={home}
          onValueChange={(v) => onChange({ home: v, group: "" })}
          options={options.map((r) => ({ value: r.name, label: r.name + (r.default ? " · " + t("services.placement.default") : "") }))}
          description={root ? root.pattern : undefined}
          error={problem === "root" ? t("services.placement.problem.root") : undefined}
        />
        )}
        {depth ? (
          <TextField
            label={t("services.placement.group")}
            mono
            spellCheck={false}
            autoComplete="off"
            placeholder={depth === 2 ? "team/app" : "team"}
            value={group}
            onChange={(e) => onChange({ home, group: e.target.value.trim() })}
            description={t("services.placement.groupHint", { n: depth })}
            error={problem === "format" || (problem === "depth" && group) ? t(("services.placement.problem." + problem) as MessageKey, { n: depth }) : undefined}
          />
        ) : null}
      </div>
      <p className="flex min-w-0 items-center gap-2 text-xs text-fg-tertiary">
        <FolderTree aria-hidden className="size-3.5 shrink-0" />
        <span className="shrink-0">{t("services.placement.preview")}</span>
        <span className="truncate font-mono text-fg-secondary">{serviceDir(root, home, group, name, "<" + t("services.placement.defaultRoot") + ">")}</span>
      </p>
    </div>
  );
}
