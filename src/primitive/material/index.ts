export {
  compareLayerPrecedence,
  ESCAPE_HATCH_CHANNELS,
  LAYER_PRECEDENCE,
  type EscapeHatchChannel,
  type EscapeHatchLease,
  type LayerPrecedence,
  type MaterialBackend,
  type MaterialBackendContext,
  type MaterialBackendId,
  type MaterialProp,
  type MaterialRecipe,
  type SurfaceRole,
  type SurfaceRolePrefixMap,
  type SurfaceRolePropsMap,
  type MaterialVarName,
} from "./types";
export {
  OPTICAL_CHANNEL_OWNERSHIP,
  OPTICAL_CHANNELS,
  OPTICAL_SURFACE_TIERS,
  OPTICAL_TIER_TOKENS,
  RETIRED_OPTICAL_PATCH_TOKENS,
  type OpticalChannelId,
  type OpticalChannelSpec,
  type OpticalSurfaceTier,
} from "./optical-pipeline";
export {
  cssMaterialBackend,
  defaultMaterialBackendRegistry,
  MaterialBackendRegistry,
  svgRefractMaterialBackend,
} from "./registry";
