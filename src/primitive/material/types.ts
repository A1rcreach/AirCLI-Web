import type { MaterialTier, SurfaceMode, ThemeName } from "../theme/names";

/** 全站语义表面角色：业务与壳层只声明角色，由主题材质管线映射具体渲染。 */
export type SurfaceRole = "chrome" | "canvas" | "panel" | "elevated" | "overlay" | "scrim";

/** 每个表面角色允许声明的材质属性集合（编译期约束角色与变量归属，杜绝跨角色误塞）。 */
export interface SurfaceRolePropsMap {
  readonly chrome: "bg" | "border" | "blur" | "shadow";
  readonly canvas: "bg";
  readonly panel: "bg" | "border" | "blur" | "shadow" | "rim";
  readonly elevated: "bg" | "border" | "blur" | "shadow" | "rim";
  readonly overlay: "bg" | "border" | "blur" | "saturate" | "shadow" | "sheen" | "rim";
  readonly scrim: "bg" | "blur";
}

export type MaterialProp<R extends SurfaceRole = SurfaceRole> = SurfaceRolePropsMap[R];

/** 表面角色 → CSS 自定义属性前缀映射（与 src/styles/tokens.css 严格 1:1 对齐）。 */
export interface SurfaceRolePrefixMap {
  readonly chrome: "chrome";
  readonly canvas: "stage";
  readonly panel: "panel";
  readonly elevated: "elevated";
  readonly overlay: "overlay";
  readonly scrim: "scrim";
}

/** 模板字面量材质变量名：如 MaterialVarName<"overlay", "bg"> === "--overlay-bg"。 */
export type MaterialVarName<
  R extends SurfaceRole,
  P extends MaterialProp<R>,
> = `--${SurfaceRolePrefixMap[R]}-${P}`;

/** 泛型材质配方：编译期禁止给 panel 误塞 overlay 变量，或给 scrim 塞入不存在的 rim。 */
export type MaterialRecipe<R extends SurfaceRole> = Partial<
  Readonly<Record<MaterialVarName<R, MaterialProp<R>>, string>>
>;

/** 5 级唯一层叠仲裁顺序（由低到高）：tokens → theme-override → backend-degrade → escape-hatch → studio-hotpatch。 */
export const LAYER_PRECEDENCE = [
  "tokens",
  "theme-override",
  "backend-degrade",
  "escape-hatch",
  "studio-hotpatch",
] as const;

export type LayerPrecedence = (typeof LAYER_PRECEDENCE)[number];

/** 比较两个层叠优先级的仲裁顺序（返回值 > 0 表示 a 覆盖 b）。 */
export function compareLayerPrecedence(a: LayerPrecedence, b: LayerPrecedence): number {
  return LAYER_PRECEDENCE.indexOf(a) - LAYER_PRECEDENCE.indexOf(b);
}

/** 6 支正交受控逃生口：每支均带显式 owner 与对称释放契约，绝不静默污染全局。 */
export const ESCAPE_HATCH_CHANNELS = [
  "material",
  "tokens",
  "stage",
  "motion",
  "skin",
  "bypass",
] as const;

export type EscapeHatchChannel = (typeof ESCAPE_HATCH_CHANNELS)[number];

export interface EscapeHatchLease {
  readonly channel: EscapeHatchChannel;
  readonly owner: string;
  readonly release: () => void;
}

/** 可替换材质后端标识：css 为默认零 JS 解析后端，svg-refract 按需懒挂载，shader 仅保留类型位。 */
export type MaterialBackendId = "css" | "svg-refract" | "shader";

export interface MaterialBackendContext {
  readonly theme: ThemeName;
  readonly surfaceMode: SurfaceMode;
  readonly materialTier: MaterialTier;
  readonly reducedTransparency: boolean;
  readonly reducedMotion: boolean;
}

/** 可替换材质后端策略接口。 */
export interface MaterialBackend {
  readonly id: MaterialBackendId;
  /** 判定当前环境与主题上下文是否允许激活该后端（原子切换前置门控）。 */
  canActivate(ctx: MaterialBackendContext): boolean;
  /** 挂载后端（可异步，如按需注入 SVG 折射滤镜）；抛错时由注册表回滚，旧后端保持完整活跃。 */
  mount(root: HTMLElement, ctx: MaterialBackendContext): void | Promise<void>;
  /** 卸载后端并对称清理其写入的根属性或辅助 DOM。 */
  unmount(root: HTMLElement): void;
  /** 写入主题级材质变量（整站作用域）。 */
  applyThemeVars(root: HTMLElement, vars: Readonly<Record<string, string>>): void;
  /** 写入局部作用域逃生口补丁，返回幂等对称清理函数（恢复写入前的值或移除）。 */
  applyScopePatch(
    target: HTMLElement,
    owner: string,
    vars: Readonly<Record<string, string>>,
  ): () => void;
}
