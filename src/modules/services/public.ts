/** 服务模块对外唯一出口。 */
export { PHASES, type Phase } from "./search";
export type { Service } from "./source";
export { LIST_POLL_MS, phaseCounts, placementText } from "./model";
export { useBytes, useOriginLabel, usePhaseLabel } from "./use-labels";
export { PhaseOrb, PhaseText, RuntimeChip } from "./labels";
export { extensionOf, writeExtensions, type ExtAction, type ExtArgs, type ExtParam } from "./ext";
export { ExtFields } from "./ExtForm";
export { useExtForm } from "./ext-form";
