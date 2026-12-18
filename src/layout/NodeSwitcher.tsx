import { DropdownMenu } from "radix-ui";
import { Check, ChevronDown, Cpu, Globe, Server } from "lucide-react";
import { clsx } from "clsx";
import { useQuery } from "@tanstack/react-query";
import { useAppClient, queryKeys } from "../api";
import { useAccessState } from "../access";
import { useNodeScope } from "../node-scope";
import { useI18n } from "../i18n/i18n-context";
import type { NodeInfo } from "../contract/contract";

export function NodeSwitcher() {
  const { t } = useI18n();
  const client = useAppClient();
  const { snapshot } = useAccessState();
  const { nodeId, label, isRemote, setNode, resetNode } = useNodeScope();

  const canListNodes = Boolean(snapshot?.ops.get("node.list")?.allow);
  const { data: nodes = [] } = useQuery<NodeInfo[]>({
    queryKey: queryKeys.nodes,
    queryFn: async () => (await client.call("node.list")).nodes ?? [],
    enabled: canListNodes,
    staleTime: 30_000,
  });

  // 单机或无 node.list 权限时不渲染多余下拉，保持界面纯粹
  if (!canListNodes && !isRemote) return null;
  if (canListNodes && nodes.length === 0 && !isRemote) return null;

  const activeNode = nodeId ? nodes.find((n) => n.id === nodeId) : undefined;
  const displayLabel = isRemote ? (activeNode?.name || label || nodeId) : t("shell.node.local");

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={t("shell.node.switch")}
        className={clsx(
          "inline-flex h-8 max-w-44 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-all duration-fast outline-none focus-visible:ring-2 focus-visible:ring-accent",
          isRemote
            ? "border-accent/45 bg-accent-soft/80 text-accent-fg shadow-[0_0_16px_-4px_var(--color-accent-glow)] hover:border-accent/70"
            : "border-line-subtle bg-(--stage-bg) text-fg-secondary hover:border-line hover:text-fg",
        )}
      >
        {isRemote ? (
          <Globe aria-hidden className="size-3.5 shrink-0 text-accent-fg" />
        ) : (
          <Server aria-hidden className="size-3.5 shrink-0 text-fg-tertiary" />
        )}
        <span className="truncate">{displayLabel}</span>
        <ChevronDown aria-hidden className="size-3 shrink-0 opacity-60" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          className="z-(--z-popover) min-w-56 origin-(--radix-dropdown-menu-content-transform-origin) rounded-lg border border-(--overlay-border) bg-(--overlay-bg) p-1.5 shadow-(--overlay-shadow) backdrop-blur-(--surface-blur) animate-pop-in"
        >
          <div className="px-2 py-1 text-2xs font-medium uppercase tracking-wider text-fg-tertiary">
            {t("shell.node.contextTitle")}
          </div>
          <DropdownMenu.Item
            onSelect={() => resetNode()}
            className="flex h-8 cursor-default select-none items-center gap-2 rounded-md px-2 text-sm text-fg outline-none transition-colors data-[highlighted]:bg-hover"
          >
            <Cpu aria-hidden className="size-3.5 text-fg-tertiary" />
            <span className="flex-1 truncate">{t("shell.node.local")}</span>
            {!isRemote ? <Check aria-hidden className="size-3.5 text-accent-fg" /> : null}
          </DropdownMenu.Item>
          {nodes.length > 0 ? <DropdownMenu.Separator className="my-1 h-px bg-line-subtle" /> : null}
          {nodes.map((node) => {
            const online = node.status === "online";
            const selected = node.id === nodeId;
            return (
              <DropdownMenu.Item
                key={node.id}
                onSelect={() => setNode(node.id, node.name || node.id)}
                className="flex h-8 cursor-default select-none items-center gap-2 rounded-md px-2 text-sm text-fg outline-none transition-colors data-[highlighted]:bg-hover"
              >
                <span
                  aria-hidden
                  className={clsx(
                    "size-2 shrink-0 rounded-full",
                    online ? "bg-state-success shadow-[0_0_0_2px_var(--color-success-tint)]" : "bg-fg-disabled",
                  )}
                />
                <span className="flex-1 truncate">{node.name || node.id}</span>
                {node.capabilities?.length ? (
                  <span className="font-mono text-2xs text-fg-tertiary">{node.capabilities[0]}</span>
                ) : null}
                {selected ? <Check aria-hidden className="size-3.5 text-accent-fg" /> : null}
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
