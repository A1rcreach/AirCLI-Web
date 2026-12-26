import "./glass-pack.css";
import type { MaterialTier, ThemeRuntimeBundle } from "../../types";
import { GlassStage } from "./GlassStage";
import { detectRefractionCapability } from "./refraction";

export const Stage: ThemeRuntimeBundle["Stage"] = GlassStage;

export function probeMaterialTier(env: {
  readonly reducedTransparency: boolean;
  readonly reducedMotion: boolean;
}): MaterialTier {
  return detectRefractionCapability(env);
}
