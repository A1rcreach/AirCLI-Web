import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { useAppClient, queryKeys } from "../../api";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { Select } from "../../components/base/Select";
import { EmptyState } from "../../components/composite/EmptyState";
import { ErrorCallout } from "../../components/composite/ErrorCallout";
import { JitNodePanel } from "./JitNodePanel";
import type { NodeInfo } from "../../contract/contract";

export function JitPage() {
  const { t } = useI18n();
  const client = useAppClient();
  const { data: nodes = [], isLoading, error, refetch } = useQuery<NodeInfo[]>({
    queryKey: queryKeys.nodes,
    queryFn: async () => (await client.call("node.list")).nodes ?? [],
  });

  const [selectedId, setSelectedId] = useState<string>("");
  const activeNodeId = selectedId || nodes[0]?.id || "";

  return (
    <PageScaffold
      title={t("nav.jit")}
      description={t("module.jit.desc")}
      eyebrow={t("nav.group.security")}
      regionLabel={t("nav.jit")}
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
        <div className="py-12 text-center text-sm text-fg-tertiary">{t("state.loading")}</div>
      ) : !activeNodeId ? (
        <EmptyState
          icon={<KeyRound aria-hidden className="size-5" />}
          title={t("jit.noNodes.title")}
          description={t("jit.noNodes.desc")}
        />
      ) : (
        <JitNodePanel nodeId={activeNodeId} />
      )}
    </PageScaffold>
  );
}
