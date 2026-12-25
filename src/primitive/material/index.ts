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
  type MaterialVarName,
  type SurfaceRole,
  type SurfaceRolePrefixMap,
  type SurfaceRolePropsMap,
} from "./types";

export {
  cssMaterialBackend,
  defaultMaterialBackendRegistry,
  MaterialBackendRegistry,
  svgRefractMaterialBackend,
} from "./registry";
