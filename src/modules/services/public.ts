/** 服务模块对外唯一出口。 */
export { PHASES, type Phase } from "./search";
export type { Service } from "./source";
export { LIST_POLL_MS, phaseCounts, placementText } from "./model";
export { useBytes, useOriginLabel, usePhaseLabel } from "./use-labels";
export { PhaseOrb, PhaseText, RuntimeChip } from "./labels";
export { extensionOf, writeExtensions, type ExtAction, type ExtArgs, type ExtParam } from "./ext";
export { ExtFields } from "./ExtForm";
export { useExtForm } from "./ext-form";

/** 跨模块取用本模块数据源的唯一入口（模块内部仍可直接 useSources()）。 */
export { useServicesSource } from "./use-services-source";

export {
  DEFAULT_IGNORE,
  MAX_IGNORE,
  MAX_ROOTS,
  ROOT_MODES,
  ROOT_PATTERNS,
  defaultHome,
  draftOf,
  groupDepth,
  installRoot,
  managedRoots,
  newRootDraft,
  placementProblem,
  rootOfDraft,
  rootProblem,
  serviceDir,
  toRoot,
  wireRoot,
  withDefault,
  type RootDraft,
  type RootMode,
  type RootPattern,
  type RootProblem,
  type ServiceRoot,
} from "./roots";
export { useServiceRoots } from "./use-service-roots";
