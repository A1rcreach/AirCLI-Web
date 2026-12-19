import type { MaterialTier } from "../../types";

/** 全局共享的轻量液体折射 SVG 滤镜 ID（由 GlassStage 在 Tier 2 时挂载）。 */
export const LIQUID_REFRACT_FILTER_ID = "aircreach-liquid-refract";

interface NavigatorUserAgentData {
  readonly brands?: readonly { readonly brand: string }[];
}

export interface RefractionProbeEnv {
  readonly reducedTransparency?: boolean;
  readonly reducedMotion?: boolean;
  readonly userAgent?: string;
  readonly userAgentDataBrands?: readonly { readonly brand: string }[];
  readonly supportsBackdropBlur?: boolean;
  readonly hasSvgDisplacement?: boolean;
}

const BLINK_BRAND_RE = /\b(?:Chromium|Google Chrome|Microsoft Edge|Opera|Brave)\b/i;
const CHROMIUM_UA_RE = /\bChrom(?:e|ium)\/\d+/i;
const NON_BLINK_UA_RE = /\b(?:Firefox|FxiOS|CriOS|EdgiOS|OPiOS)\b/i;

/**
 * 探测当前运行环境是否为支持 SVG backdrop-filter 液体折射的 Chromium Blink 引擎。
 * 严禁依赖会误判的 CSS.supports("backdrop-filter", "url(#...)")。
 */
export function isChromiumBlink(
  env?: Pick<RefractionProbeEnv, "userAgent" | "userAgentDataBrands">,
): boolean {
  const nav = globalThis.navigator as (Navigator & { userAgentData?: NavigatorUserAgentData }) | undefined;
  const ua = env?.userAgent ?? nav?.userAgent ?? "";
  if (NON_BLINK_UA_RE.test(ua)) return false;

  const brands = env?.userAgentDataBrands ?? nav?.userAgentData?.brands;
  if (brands && brands.length > 0) {
    return brands.some((entry) => BLINK_BRAND_RE.test(entry.brand));
  }

  return CHROMIUM_UA_RE.test(ua);
}

/** 检测基础光学模糊（backdrop-filter: blur）是否可用。 */
export function supportsBackdropBlur(
  env?: Pick<RefractionProbeEnv, "supportsBackdropBlur">,
): boolean {
  if (typeof env?.supportsBackdropBlur === "boolean") return env.supportsBackdropBlur;
  const css = globalThis.CSS;
  if (!css || typeof css.supports !== "function") return true;
  return (
    css.supports("backdrop-filter", "blur(1px)") ||
    css.supports("-webkit-backdrop-filter", "blur(1px)")
  );
}

/**
 * 三级硬件自适应光学折射能力探测：
 * - Tier 0：减弱透明或不支持基础 backdrop-filter，退化为纯净瓷白实面；
 * - Tier 1：Safari / Firefox / 通用浏览器或减弱动态环境，启用多层通透光学模糊玻璃；
 * - Tier 2：Chromium Blink 且支持 SVGFEDisplacementMapElement，且未开启减弱透明/动态，启用轻量液体折射。
 */
export function detectRefractionCapability(env?: RefractionProbeEnv): MaterialTier {
  if (env?.reducedTransparency) return 0;
  if (!supportsBackdropBlur(env)) return 0;
  if (env?.reducedMotion) return 1;

  const hasDisplacement =
    env?.hasSvgDisplacement ?? typeof globalThis.SVGFEDisplacementMapElement !== "undefined";
  if (hasDisplacement && isChromiumBlink(env)) return 2;

  return 1;
}

export interface ResolveGlassTierOptions {
  readonly reducedTransparency?: boolean;
  readonly reducedMotion?: boolean;
  /** 外部性能守卫下发的材质档位上限（null/undefined 表示不限）。 */
  readonly ceiling?: MaterialTier | null;
  readonly env?: RefractionProbeEnv;
}

/** 结合硬件能力探测与外部性能守卫天花板，计算旗舰玻璃主题的最终有效材质档位。 */
export function resolveGlassMaterialTier(options?: ResolveGlassTierOptions): MaterialTier {
  const detected = detectRefractionCapability({
    ...options?.env,
    reducedTransparency: options?.reducedTransparency ?? options?.env?.reducedTransparency,
    reducedMotion: options?.reducedMotion ?? options?.env?.reducedMotion,
  });
  const ceiling = options?.ceiling;
  if (ceiling === null || ceiling === undefined) return detected;
  return Math.min(detected, ceiling) as MaterialTier;
}
