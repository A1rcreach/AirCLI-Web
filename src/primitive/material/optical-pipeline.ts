/**
 * 单一所有权 5 通道语义表面光学管线契约（Single-Owner 5-Channel Optical Surface Pipeline）。
 *
 * 架构原则：
 * - @layer materials 是所有语义表面（panel / elevated / overlay）的唯一样式消费者；
 * - 主题包（@layer theme-override）只提供物理光学配方令牌，绝不对 [data-surface] 叠写 box-shadow 或私自篡改饱和度；
 * - 5 条光学通道严格正交、单一所有权，杜绝多层白边叠加过曝与深色画布外发光发脏。
 */

/** 5 条正交光学通道（按从底到顶、从外到内的物理渲染顺序声明）。 */
export const OPTICAL_CHANNELS = [
  "substrate-refraction",
  "darkened-contact",
  "specular-catchlight",
  "inner-thickness",
  "surface-tiering",
] as const;

export type OpticalChannelId = (typeof OPTICAL_CHANNELS)[number];

/** 参与 5 通道光学分权的三级前景语义表面（权重递进：panel < elevated < overlay）。 */
export const OPTICAL_SURFACE_TIERS = ["panel", "elevated", "overlay"] as const;

export type OpticalSurfaceTier = (typeof OPTICAL_SURFACE_TIERS)[number];

export interface OpticalChannelSpec {
  readonly id: OpticalChannelId;
  /** 该通道在 @layer materials 中的唯一 CSS 属性 / 伪元素所有者。 */
  readonly owner: string;
  /** 通道消费的语义令牌集合（全部在 :root 声明安全回退值）。 */
  readonly tokens: readonly string[];
  /** 禁止该通道或主题包违反的反模式契约。 */
  readonly invariant: string;
}

export const OPTICAL_CHANNEL_OWNERSHIP: Readonly<Record<OpticalChannelId, OpticalChannelSpec>> = {
  "substrate-refraction": {
    id: "substrate-refraction",
    owner: "background + backdrop-filter (@layer materials)",
    tokens: [
      "--card-bg",
      "--surface-blur",
      "--panel-backdrop-saturate",
      "--elevated-backdrop-blur",
      "--elevated-backdrop-saturate",
      "--overlay-bg",
      "--overlay-blur",
      "--overlay-saturate",
    ],
    invariant: "单一 backdrop-filter 合成入口，保持高饱和折射（不降级 saturate），SDF 透镜仅在倒角外环折射。",
  },
  "darkened-contact": {
    id: "darkened-contact",
    owner: "box-shadow outer layers (@layer materials)",
    tokens: ["--panel-contact-shadow", "--elevated-contact-shadow", "--overlay-shadow"],
    invariant: "外侧仅由深黑暗缝与物理衰减接触影/环境影构成，严禁在深色画布上叠加亮色外发光。",
  },
  "specular-catchlight": {
    id: "specular-catchlight",
    owner: "::before / ::after mask-composite exclude rim (@layer materials)",
    tokens: [
      "--border-gradient-card-angle",
      "--border-gradient-card-stop-1",
      "--border-gradient-card-stop-2",
      "--border-gradient-card-stop-3",
      "--border-gradient-card-stop-4",
      "--border-gradient-card-hover-stop-1",
      "--border-gradient-elevated",
      "--overlay-rim",
    ],
    invariant: "::before 是卡片/抬升条亮边的唯一所有者，禁止在 box-shadow 中叠写高亮度 inset 白色菲涅尔边。",
  },
  "inner-thickness": {
    id: "inner-thickness",
    owner: "background-image + box-shadow inner hairline (@layer materials)",
    tokens: ["--card-sheen", "--panel-thickness-shadow", "--elevated-thickness-shadow", "--overlay-sheen"],
    invariant: "仅以极微弱（< 0.08）顶内发丝与底内暗收口表现 2mm 烟熏玻璃厚度，不得发灰发白。",
  },
  "surface-tiering": {
    id: "surface-tiering",
    owner: "panel < elevated < overlay semantic roles (@layer materials)",
    tokens: [
      "--panel-contact-shadow",
      "--elevated-contact-shadow",
      "--overlay-shadow",
      "--border-gradient-card-stop-1",
      "--border-gradient-elevated",
      "--overlay-rim",
    ],
    invariant: "按空间层级严格分权：主机内容卡（panel）最克制，顶部总览条（elevated）居中，浮层（overlay）景深最强。",
  },
};

/** 已被彻底清退的旧多头光学补丁前缀（回归守卫禁止回潮）。 */
export const RETIRED_OPTICAL_PATCH_TOKENS = [
  "--lumen-fresnel-strength",
  "--lumen-fresnel-edge",
  "--lumen-fresnel-rim",
  "--lumen-fresnel-back",
  "--lumen-transmit-color",
  "--lumen-transmit-warm",
  "--lumen-transmit-distance",
  "--lumen-transmit-blur",
  "--lumen-lens-saturate",
] as const;

/** 三级表面在 5 通道下的消费令牌矩阵（供单测与静态守卫锁定单一真相源）。 */
export const OPTICAL_TIER_TOKENS: Readonly<Record<OpticalSurfaceTier, readonly string[]>> = {
  panel: [
    "--card-bg",
    "--card-sheen",
    "--surface-blur",
    "--panel-backdrop-saturate",
    "--panel-thickness-shadow",
    "--panel-contact-shadow",
    "--border-gradient-card-angle",
    "--border-gradient-card-stop-1",
  ],
  elevated: [
    "--surface-hero-bg",
    "--card-sheen",
    "--elevated-backdrop-blur",
    "--elevated-backdrop-saturate",
    "--elevated-thickness-shadow",
    "--elevated-contact-shadow",
    "--border-gradient-elevated",
  ],
  overlay: [
    "--overlay-bg",
    "--overlay-sheen",
    "--overlay-blur",
    "--overlay-saturate",
    "--overlay-rim",
    "--overlay-shadow",
  ],
};
