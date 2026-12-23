/** 节点（联邦治理）模块对外唯一出口。 */
export { asNodeStatus, staleHint, type NodeStatus } from "./model";
export type { NodeDetail, NodeRecord } from "./source";
export { NodeStatusBadge } from "./labels";
export { InventoryList } from "./InventoryList";
export { NodeEditDialog } from "./NodeEditDialog";
export { DesiredDialog } from "./DesiredDialog";
export { usePrefetchNodeDetail, useNodeDetailGovernance } from "./use-node-prefetch";
