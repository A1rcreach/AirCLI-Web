import "./glass-pack.css";
import type { MaterialTier, ThemeRuntimeBundle, ThemeSkinMap } from "../../types";
import { GlassStage } from "./GlassStage";
import {
  GlassButtonSkin,
  GlassCardSkin,
  GlassOverlaySkin,
  GlassSidebarChromeSkin,
  GlassTopbarChromeSkin,
} from "./GlassSkins";
import { detectRefractionCapability } from "./refraction";

export const Stage: ThemeRuntimeBundle["Stage"] = GlassStage;

export const skins: ThemeSkinMap = {
  button: GlassButtonSkin,
  card: GlassCardSkin,
  overlay: GlassOverlaySkin,
  sidebarChrome: GlassSidebarChromeSkin,
  topbarChrome: GlassTopbarChromeSkin,
};

export function probeMaterialTier(env: {
  readonly reducedTransparency: boolean;
  readonly reducedMotion: boolean;
}): MaterialTier {
  return detectRefractionCapability(env);
}
