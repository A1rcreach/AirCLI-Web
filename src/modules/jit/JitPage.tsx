import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { useAvailability } from "../../access";
import { useAppClient, queryKeys } from "../../api";
import { useI18n } from "../../i18n/i18n-context";
import { KpiGridSkeleton, ListSkeleton } from "../../primitive/loading";
import { PageScaffold } from "../../layout/PageScaffold";
import { KpiTile, MetricIcon } from "../../components/visual";
import * as m from "motion/react-m";
import { SPRING_SNAPPY } from "../../primitive/motion";
import { Select } from "../../components/base/Select";
import { EmptyState } from "../../components/composite/EmptyState";
import { ErrorCallout } from "../../components/composite/ErrorCallout";
import { JitNodePanel } from "./JitNodePanel";
import type { NodeInfo } from "../../contract/contract";

export function JitPage() {
  const { t } = useI18n();
  const client = useAppClient();
  const canListNodes = useAvailability("node.list").state === "available";
  const { data: nodes = [], isLoading, error, refetch } = useQuery<NodeInfo[]>({
    queryKey: queryKeys.hub.nodes.directory,
    queryFn: async () => (await client.call("node.list")).nodes ?? [],
    enabled: canListNodes,
  });

  const [selectedId, setSelectedId] = useState<string>("");
  const activeNodeId = selectedId || nodes[0]?.id || "";

  return (
    <PageScaffold
      title={t("nav.jit")}
      description={t("module.jit.desc")}
      eyebrow={t("nav.global.governance")}
      regionLabel={t("nav.jit")}
      meta={
        <span className="inline-flex items-center gap-1.5 text-xs text-fg-tertiary">
          <MetricIcon kind="security" tinted size="xs" />
          <span>{nodes.length}</span>
        </span>
      }
      actions={
        nodes.length > 0 ? (
          <div className="w-56">
            <Select
              label={t("jit.selectNode")}
              value={activeNodeId}
              onValueChange={setSelectedId}
              options={nodes.map((n) => ({
                value: n.id,
                label: n.name ? `${n.name} (${n.id})` : n.id,
              }))}
            />
          </div>
        ) : null
      }
    >
      {error ? (
        <ErrorCallout error={error} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <div className="flex flex-col gap-4"><KpiGridSkeleton count={3} columns={3} label={t("state.loading")} /><ListSkeleton rows={4} /></div>
      ) : !activeNodeId ? (
        <EmptyState
          icon={<KeyRound aria-hidden className="size-5" />}
          title={t("jit.noNodes.title")}
          description={t("jit.noNodes.desc")}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <m.section
            aria-label={t("nav.jit")}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING_SNAPPY}
            className="grid grid-cols-2 gap-2.5 narrow:grid-cols-3"
          >
            <KpiTile label={t("jit.selectNode")} value={nodes.find((n) => n.id === activeNodeId)?.name || activeNodeId} icon="hosts" iconTinted />
            <KpiTile label={t("nodes.fleet.stat.total")} value={nodes.length} icon="hub" iconTinted />
            <KpiTile label={t("nav.jit")} value="JIT" tone="accent" icon="security" iconTinted />
          </m.section>
          <JitNodePanel nodeId={activeNodeId} />
        </div>
      )}
    </PageScaffold>
  );
}
