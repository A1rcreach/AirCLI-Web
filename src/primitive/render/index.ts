export type {
  AuroraQualityParams,
  AuroraRenderMountOptions,
  AuroraRenderStrategy,
  AuroraRendererSession,
  RenderCapability,
  RenderMaterialTier,
  RenderProbeEnv,
  RenderRuntimeState,
  AuroraStageOwner,
  RenderStrategyId,
} from "./types";
export {
  defaultRenderCapabilityProbe,
  deriveRenderCapability,
  getRenderCapability,
  isMobileWebKit,
  probeBackdropBlur,
  probeCspAllowsWorker,
  probeMainThreadWebGL,
  probeOffscreenTransfer,
  probeWorkerWebGL,
  RenderCapabilityProbe,
  resetRenderCapabilityCache,
} from "./probe";
export { OffscreenCanvasWorkerStrategy, type OffscreenWorkerStrategyOptions } from "./strategies/offscreenWorker";
export { MainThreadWebGLStrategy, type MainThreadWebGLStrategyOptions } from "./strategies/mainThreadWebGL";
export { CssSilkAuroraStrategy } from "./strategies/cssSilkAurora";
export { defaultRenderRegistry, RenderRegistry } from "./registry";
export { resolveAuroraStageOwner } from "./types";
export { registerStageThemeCommitter, registerStageTransitionFreeze } from "../theme/stage-barrier";
