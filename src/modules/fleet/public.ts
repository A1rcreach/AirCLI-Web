/** 联邦节点治理模块对外唯一出口。 */
export { asNodeStatus, staleHint, type NodeStatus } from "./model";
export type { FleetSource, HubStatus, NodeDetail, NodeRecord } from "./source";
export { NodeStatusBadge } from "./labels";
export { InventoryList } from "./InventoryList";
export { NodeEditDialog } from "./NodeEditDialog";
export { DesiredDialog } from "./DesiredDialog";
export { usePrefetchNodeDetail, useNodeDetailGovernance } from "./use-node-prefetch";
export { useFleetSource } from "./use-fleet-source";
