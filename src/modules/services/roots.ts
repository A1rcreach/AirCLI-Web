import type { ServiceRoot as WireRoot } from "../../contract/contract";
import { includesLiteral } from "../../primitive/includes-literal";

/**
 * 服务根（service.discovery.config / service.discovery.items 的 roots，后端 domain/layout）：一个目录里每个条目是一个服务，按固定的布局排开。
 * 内建根是全新安装时建的那个（受管、{service}、默认监控），只能改默认监控与忽略模式，不能删；其余根由管理员自建：
 * managed 根在安装根下（<root>/<name>），可以在里面新建服务；watch 根可以在 .airctl 之外任何地方，只扫描不建服务。
 * 默认根（default）与内建根是两回事：恰好一个受管根是默认根，契约里不写 home 的服务落在它里面；管理员可以把任何受管根设为默认。
 * 前端不认识任何固定的根名：默认根一律从后端回答的 roots 里读。
 */
export const ROOT_PATTERNS = ["{service}", "{group}/{service}", "{group}/{group}/{service}"] as const;
export type RootPattern = (typeof ROOT_PATTERNS)[number];
export const ROOT_MODES = ["managed", "watch"] as const;
export type RootMode = (typeof ROOT_MODES)[number];

export interface ServiceRoot {
  name: string;
  path: string;
  pattern: string;
  mode: string;
  monitorDefault: boolean;
  ignore: readonly string[];
  /** 不写 home 的服务落在这里（恰好一个，且是受管根） */
  default: boolean;
  builtin: boolean;
}

/** 后端每个根不填忽略模式时用的默认值（layout.DefaultIgnore） */
export const DEFAULT_IGNORE: readonly string[] = [".*", "README*", "readme*", "*.md", "LICENSE*", "NOTICE*"];
/** 根数与每个根的忽略模式数上限（layout.MaxRoots / MaxIgnore） */
export const MAX_ROOTS = 32;
export const MAX_IGNORE = 32;

export const toRoot = (r: WireRoot): ServiceRoot => ({ name: r.name, path: r.path, pattern: r.pattern, mode: r.mode, monitorDefault: r.monitor_default, ignore: r.ignore ?? [], default: r.default, builtin: r.builtin });
export const wireRoot = (r: ServiceRoot): WireRoot => ({ name: r.name, path: r.path, pattern: r.pattern, mode: r.mode, monitor_default: r.monitorDefault, ignore: [...r.ignore], default: r.default, builtin: r.builtin });

/** 布局里的分组层数：{service} 0 层，{group}/{service} 1 层，{group}/{group}/{service} 2 层 */
export const groupDepth = (pattern: string): number => pattern.split("{group}").length - 1;

/** 能新建服务的根：受管根，默认根在最前 */
export function managedRoots(roots: readonly ServiceRoot[]): ServiceRoot[] {
  return roots.filter((r) => r.mode === "managed").sort((a, b) => Number(b.default) - Number(a.default) || a.name.localeCompare(b.name));
}

/** 默认根的名字（新建与收养默认选中的 home）；读不到根列表的人是 ""（不写 home，由后端放进默认根） */
export const defaultHome = (roots: readonly ServiceRoot[] | null): string => roots?.find((r) => r.default)?.name ?? "";

/** 把 name 设为默认根：其余的都取消默认；不是受管根时原样返回 */
export function withDefault(roots: readonly ServiceRoot[], name: string): ServiceRoot[] {
  if (!roots.some((r) => r.name === name && r.mode === "managed")) return [...roots];
  return roots.map((r) => ({ ...r, default: r.name === name }));
}

/** 安装根：内建根的上一级（受管根都在它下面，<root>/<name>） */
export function installRoot(roots: readonly ServiceRoot[]): string {
  const builtin = roots.find((r) => r.builtin);
  return builtin ? builtin.path.slice(0, builtin.path.lastIndexOf("/")) || "/" : "";
}

const SEGMENT = /^[a-z0-9][a-z0-9-]{0,62}$/;

/** 服务根名（validate.ServiceHome）：小写字母、数字、连字符 */
export const rootNameOk = (name: string): boolean => SEGMENT.test(name);

/** 分组路径的问题（validate.ServiceGroup + 根的层数）：null 是没问题 */
export function groupProblem(root: ServiceRoot, group: string): "format" | "depth" | null {
  const want = groupDepth(root.pattern);
  const parts = group ? group.split("/") : [];
  if (parts.some((p) => !SEGMENT.test(p))) return "format";
  return parts.length === want ? null : "depth";
}

/** 服务目录的预览：<根路径>/<分组>/<服务名>；根路径不知道（非管理员看不到根列表）时用根名，根名也不知道时用 fallback（“默认根”） */
export function serviceDir(root: ServiceRoot | null, home: string, group: string, name: string, fallback = ""): string {
  return [root?.path || home || fallback, group, name || "<name>"].filter(Boolean).join("/");
}

/** 服务目录位置的问题：home 不是受管根（root），或分组不合根的布局（format / depth）；null 是没问题 */
export function placementProblem(roots: readonly ServiceRoot[], home: string, group: string): "root" | "format" | "depth" | null {
  const root = managedRoots(roots).find((r) => r.name === home);
  return root ? groupProblem(root, group) : "root";
}

/**
 * 看不到根列表的人的占位：只知道“有一个默认根”，名字与路径都不知道；选它时不写 home，后端放进默认根。
 * 布局按 {service} 预览（默认根的真实布局以服务端为准）。
 */
export const defaultOnly: ServiceRoot = { name: "", path: "", pattern: "{service}", mode: "managed", monitorDefault: true, ignore: DEFAULT_IGNORE, default: true, builtin: false };

/** 根配置编辑里的一个草稿；managed 根的路径由安装根和名字决定，不填 */
export interface RootDraft {
  name: string;
  path: string;
  pattern: RootPattern;
  mode: RootMode;
  monitorDefault: boolean;
  ignore: readonly string[];
}

export const newRootDraft = (): RootDraft => ({ name: "", path: "", pattern: "{service}", mode: "managed", monitorDefault: true, ignore: DEFAULT_IGNORE });

export function draftOf(r: ServiceRoot): RootDraft {
  return {
    name: r.name,
    path: r.path,
    pattern: includesLiteral(ROOT_PATTERNS, r.pattern) ? r.pattern : "{service}",
    mode: r.mode === "watch" ? "watch" : "managed",
    monitorDefault: r.monitorDefault,
    ignore: r.ignore,
  };
}

/** 草稿变成要提交的根：受管根的路径是 <安装根>/<名字>；内建与默认标记跟着编辑行（新根两者都不是） */
export function rootOfDraft(d: RootDraft, base: string, was: Pick<ServiceRoot, "builtin" | "default"> = { builtin: false, default: false }): ServiceRoot {
  return { name: d.name, path: d.mode === "managed" ? base + "/" + d.name : d.path, pattern: d.pattern, mode: d.mode, monitorDefault: d.monitorDefault, ignore: d.ignore, default: was.default, builtin: was.builtin };
}

export type RootProblem = "name" | "taken" | "path" | "overlap" | "airctl" | "ignore" | "count" | "defaultWatch";

const within = (parent: string, p: string) => p === parent || p.startsWith(parent.endsWith("/") ? parent : parent + "/");

/** 草稿的即时校验（后端 layout.CheckRoots 的规则，最终以服务端为准）；others 是其余的根，isDefault 是它是不是默认根（默认根必须受管） */
export function rootProblem(d: RootDraft, others: readonly ServiceRoot[], base: string, isDefault = false): RootProblem | null {
  if (isDefault && d.mode !== "managed") return "defaultWatch";
  if (!rootNameOk(d.name)) return "name";
  if (others.some((o) => o.name === d.name)) return "taken";
  const path = d.mode === "managed" ? base + "/" + d.name : d.path;
  if (!/^\/./.test(path) || path.endsWith("/") || path.includes("//") || /(^|\/)\.\.?(\/|$)/.test(path)) return "path";
  if (base && (within(base + "/.airctl", path) || within(path, base + "/.airctl") || path === base)) return "airctl";
  if (others.some((o) => within(o.path, path) || within(path, o.path))) return "overlap";
  if (d.ignore.length > MAX_IGNORE || d.ignore.some((p) => !p || p.includes("/"))) return "ignore";
  return null;
}
