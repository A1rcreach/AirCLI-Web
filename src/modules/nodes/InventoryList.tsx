import { AlertTriangle } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Badge } from "../../components/base/Badge";
import { PhaseOrb, RuntimeChip } from "../services/labels";
import { placementText } from "../services/model";
import { useOriginLabel, usePhaseLabel } from "../services/use-labels";
import { inventoryPhase, parseInventory } from "./inventory";

/**
 * 节点库存快照的结构化列表：沿用服务列表的行式视觉（相位圆点、等宽服务名、运行时标签），
 * 但只读、不链接到本机服务页——快照里的服务属于那台节点，不是当前控制面。
 */
export function InventoryList({ json }: { json: string }) {
  const { t } = useI18n();
  const phaseLabel = usePhaseLabel();
  const originLabel = useOriginLabel();
  const parsed = parseInventory(json);
  if (!parsed.ok) {
    return (
      <p role="alert" className="flex items-start gap-2 rounded-md border border-state-danger/30 bg-state-danger/5 px-3 py-2 text-sm text-state-danger">
        <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>{t("nodes.inventory.unparsable")}</span>
      </p>
    );
  }
  if (parsed.services.length === 0) {
    return <p className="text-sm text-fg-tertiary">{t("nodes.inventory.empty")}</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-fg-tertiary">{t("nodes.inventory.count", { n: parsed.services.length })}</p>
      <ul aria-label={t("nodes.inventory.title")} className="flex flex-col gap-0.5 rounded-md border border-line-subtle bg-inset p-1.5">
        {parsed.services.map((s, i) => {
          const phase = inventoryPhase(s.phase);
          return (
            <li key={s.name + "#" + i} className="flex items-center gap-3 rounded-md px-3 py-2.5">
              <PhaseOrb phase={phase} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-mono text-sm font-medium text-fg">{s.name}</span>
                  {s.installed ? null : <Badge tone="warning">{t("services.notInstalled")}</Badge>}
                </span>
                <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-fg-tertiary">
                  <span className="shrink-0">{phaseLabel(phase)}</span>
                  {placementText(s) ? (
                    <>
                      <span aria-hidden>·</span>
                      <span className="truncate font-mono text-2xs">{placementText(s)}</span>
                    </>
                  ) : null}
                  {s.origin ? (
                    <>
                      <span aria-hidden>·</span>
                      <span className="truncate">{originLabel(s.origin)}</span>
                    </>
                  ) : null}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <RuntimeChip runtime={s.runtime} />
                {s.ports.length ? (
                  <span className="font-mono text-2xs text-fg-tertiary">
                    <span className="sr-only">{t("nodes.inventory.ports")} </span>
                    {s.ports.map((p) => ":" + p).join(" ")}
                  </span>
                ) : null}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
