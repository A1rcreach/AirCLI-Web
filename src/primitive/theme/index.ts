export type {
  DocumentWithViewTransition,
  ThemeTransitionChannel,
  ThemeTransitionExecutionContext,
  ThemeTransitionGeometry,
  ThemeTransitionOrigin,
  ThemeTransitionPolicyInput,
  ThemeTransitionRequest,
  ThemeTransitionResult,
  ThemeTransitionStrategy,
  ViewTransitionLike,
} from "./types";
export {
  computeTransitionGeometry,
  DEFAULT_THEME_TRANSITION_DURATION_MS,
  extractOriginFromEvent,
  isAuroraSuspendedRoot,
  resolveThemeTransitionChannel,
  supportsNativeViewTransition,
  THEME_TRANSITION_EASING,
} from "./policy";
export {
  InstantTokenSwapStrategy,
  SilkFallbackStrategy,
  ViewTransitionAuroraStrategy,
} from "./strategies";
export {
  defaultThemeTransitionOrchestrator,
  ThemeTransitionOrchestrator,
  type ThemeTransitionOrchestratorOptions,
} from "./orchestrator";
export {
  clearStageThemeCommitters,
  commitStageTheme,
  registerStageThemeCommitter,
  STAGE_COMMIT_TIMEOUT_MS,
  type StageThemeCommitHandler,
} from "./stage-barrier";
