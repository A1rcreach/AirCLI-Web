import { ArrowRight, AlertTriangle } from "lucide-react";
import { NavigationCue } from "../../components/base/NavigationCue";
import { Badge, type BadgeTone } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Drawer } from "../../components/base/Drawer";
import { DetailSection } from "../../components/composite/DetailSection";
import { Fields } from "../../components/composite/Fields";
import { useI18n } from "../../i18n/i18n-context";
import { tKey } from "../../i18n/locale";
import { useCurrentHostId, useNavigation } from "../../navigation";
import {
  traceLineage,
  type TopologyGap,
  type TopologyGraph,
  type TopologyNode,
  type TopologyTone,
} from "./model";

export interface TopologyDetailDrawerProps {
  graph: TopologyGraph;
  node: TopologyNode | null;
  onClose: () => void;
  onSelectNode: (nodeId: string) => void;
}

const BADGE_TONE: Record<TopologyTone, BadgeTone> = {
  healthy: "success",
  expiring: "warning",
  warning: "warning",
  danger: "danger",
  neutral: "neutral",
};

function gapMessageKey(gap: TopologyGap) {
  switch (gap.kind) {
    case "no_cert":
      return "topology.gap.noCert" as const;
    case "missing_cert":
      return "topology.gap.missingCert" as const;
    case "unmatched_upstream":
      return "topology.gap.unmatchedUpstream" as const;
  }
}

export function TopologyDetailDrawer({
  graph,
  node,
  onClose,
  onSelectNode,
}: TopologyDetailDrawerProps) {
  const { t } = useI18n();
  const hostId = useCurrentHostId();
  const { navigate } = useNavigation();

  const lineage = node ? traceLineage(graph, node.id) : null;
  const nodeGaps = node ? graph.gaps.filter((g) => g.nodeId === node.id) : [];

  const jumpToEntity = () => {
    if (!node) return;
    onClose();
    if (node.layer === "gateway") {
      void navigate({ to: "/hosts/$hostId/sites", params: { hostId } });
    } else if (node.layer === "certificate") {
      void navigate({
        to: "/hosts/$hostId/certificates/$name",
        params: { hostId, name: node.entityName },
      });
    } else if (node.layer === "service") {
      void navigate({
        to: "/hosts/$hostId/services/$name",
        params: { hostId, name: node.entityName },
      });
    } else {
      void navigate({
        to: "/hosts/$hostId",
        params: { hostId: node.entityName },
      });
    }
  };

  return (
    <Drawer
      open={Boolean(node)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      side="right"
      size="md"
      title={node ? node.label : t("topology.drawer.title")}
      description={node ? `${tKey(t, "topology.layer.", node.layer)} · ${node.subtitle}` : undefined}
      footer={
        node ? (
          <div className="flex w-full items-center justify-between gap-2">
            <Button size="sm" variant="ghost" onClick={onClose}>
              {t("topology.controls.clearFocus")}
            </Button>
            <Button
              size="sm"
              variant="primary"
              icon={<NavigationCue kind="drill" />}
              onClick={jumpToEntity}
            >
              {tKey(t, "topology.drawer.jump.", node.layer)}
            </Button>
          </div>
        ) : undefined
      }
    >
      {node && lineage ? (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={BADGE_TONE[node.tone]}>{tKey(t, "topology.tone.", node.tone)}</Badge>
            <Badge tone="neutral">{tKey(t, "topology.layer.", node.layer)}</Badge>
          </div>

          <DetailSection title={t("topology.drawer.meta")}>
            <Fields
              items={node.meta.map((entry) => {
                let value = entry.value;
                if (entry.labelKey === "topology.meta.expiry" && node.certDaysLeft !== undefined) {
                  value =
                    node.certDaysLeft <= 0
                      ? t("topology.meta.expired")
                      : t("topology.meta.expiryDays", { n: node.certDaysLeft });
                }
                return [t(entry.labelKey), value, entry.mono ? { mono: true } : undefined];
              })}
            />
          </DetailSection>

          <DetailSection title={`${t("topology.drawer.upstream")} (${lineage.upstreamNodes.length})`}>
            {lineage.upstreamNodes.length === 0 ? (
              <p className="text-xs text-fg-tertiary">{t("topology.drawer.noUpstream")}</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {lineage.upstreamNodes.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectNode(item.id)}
                    className="material-rim-subtle flex items-center justify-between gap-2 rounded-lg bg-inset/60 px-3 py-2 text-left transition-colors hover:bg-hover"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-fg">{item.label}</p>
                      <p className="truncate font-mono text-2xs text-fg-tertiary">
                        {tKey(t, "topology.layer.", item.layer)} · {item.subtitle}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Badge tone={BADGE_TONE[item.tone]}>{tKey(t, "topology.tone.", item.tone)}</Badge>
                      <ArrowRight aria-hidden className="size-3.5 text-fg-tertiary" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </DetailSection>

          <DetailSection title={`${t("topology.drawer.downstream")} (${lineage.downstreamNodes.length})`}>
            {lineage.downstreamNodes.length === 0 ? (
              <p className="text-xs text-fg-tertiary">{t("topology.drawer.noDownstream")}</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {lineage.downstreamNodes.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectNode(item.id)}
                    className="material-rim-subtle flex items-center justify-between gap-2 rounded-lg bg-inset/60 px-3 py-2 text-left transition-colors hover:bg-hover"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-fg">{item.label}</p>
                      <p className="truncate font-mono text-2xs text-fg-tertiary">
                        {tKey(t, "topology.layer.", item.layer)} · {item.subtitle}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Badge tone={BADGE_TONE[item.tone]}>{tKey(t, "topology.tone.", item.tone)}</Badge>
                      <ArrowRight aria-hidden className="size-3.5 text-fg-tertiary" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </DetailSection>

          {nodeGaps.length > 0 ? (
            <DetailSection title={t("topology.drawer.gaps")}>
              <div className="flex flex-col gap-2">
                {nodeGaps.map((gap) => (
                  <div
                    key={gap.id}
                    className="flex items-start gap-2 rounded-lg border border-state-warning/30 bg-state-warning-soft/45 px-3 py-2 text-xs text-fg-secondary"
                  >
                    <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0 text-state-warning" />
                    <span>{t(gapMessageKey(gap), gap.params)}</span>
                  </div>
                ))}
              </div>
            </DetailSection>
          ) : null}
        </div>
      ) : null}
    </Drawer>
  );
}
