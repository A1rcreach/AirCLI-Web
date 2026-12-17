import { BuiltinServiceRoot, type ServiceRoot as WireRoot } from "../../contract/contract";

/**
 * 服务根（service.discovery.config / service.discovery.items 的 roots，后端 domain/layout）：一个目录里每个条目是一个服务，按固定的布局排开。
 * 内建根只有 services（受管、{service}、默认监控），只能改默认监控与忽略模式，不能删；其余根由管理员自建：
 * managed 根在安装根下（<root>/<name>），可以在里面新建服务；watch 根可以在 .airctl 之外任何地方，只扫描不建服务。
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
  builtin: boolean;
}

/** 后端每个根不填忽略模式时用的默认值（layout.DefaultIgnore） */
export const DEFAULT_IGNORE: readonly string[] = [".*", "README*", "readme*", "*.md", "LICENSE*", "NOTICE*"];
/** 根数与每个根的忽略模式数上限（layout.MaxRoots / MaxIgnore） */
export const MAX_ROOTS = 32;
export const MAX_IGNORE = 32;

export const toRoot = (r: WireRoot): ServiceRoot => ({ name: r.name, path: r.path, pattern: r.pattern, mode: r.mode, monitorDefault: r.monitor_default, ignore: r.ignore ?? [], builtin: r.builtin });
export const wireRoot = (r: ServiceRoot): WireRoot => ({ name: r.name, path: r.path, pattern: r.pattern, mode: r.mode, monitor_default: r.monitorDefault, ignore: [...r.ignore], builtin: r.builtin });

/** 布局里的分组层数：{service} 0 层，{group}/{service} 1 层，{group}/{group}/{service} 2 层 */
export const groupDepth = (pattern: string): number => pattern.split("{group}").length - 1;

/** 能新建服务的根：受管根，内建根在最前 */
export function managedRoots(roots: readonly ServiceRoot[]): ServiceRoot[] {
  return roots.filter((r) => r.mode === "managed").sort((a, b) => Number(b.builtin) - Number(a.builtin) || a.name.localeCompare(b.name));
}

/** 安装根：内建根 services 的上一级（受管根都在它下面，<root>/<name>） */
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

/** 服务目录的预览：<根路径>/<分组>/<服务名>；根路径不知道（非管理员看不到根列表）时用根名 */
export function serviceDir(root: ServiceRoot | null, home: string, group: string, name: string): string {
  return [root?.path || home, group, name || "<name>"].filter(Boolean).join("/");
}

/** 服务目录位置的问题：home 不是受管根（root），或分组不合根的布局（format / depth）；null 是没问题 */
export function placementProblem(roots: readonly ServiceRoot[], home: string, group: string): "root" | "format" | "depth" | null {
  const root = managedRoots(roots).find((r) => r.name === home);
  return root ? groupProblem(root, group) : "root";
}

/** 只知道内建根时（看不到根列表的人）的占位：路径未知，按名字预览 */
export const builtinOnly: ServiceRoot = { name: BuiltinServiceRoot, path: "", pattern: "{service}", mode: "managed", monitorDefault: true, ignore: DEFAULT_IGNORE, builtin: true };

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
    pattern: (ROOT_PATTERNS as readonly string[]).includes(r.pattern) ? (r.pattern as RootPattern) : "{service}",
    mode: r.mode === "watch" ? "watch" : "managed",
    monitorDefault: r.monitorDefault,
    ignore: r.ignore,
  };
}

/** 草稿变成要提交的根：受管根的路径是 <安装根>/<名字> */
export function rootOfDraft(d: RootDraft, base: string, builtin: boolean): ServiceRoot {
  return { name: d.name, path: d.mode === "managed" ? base + "/" + d.name : d.path, pattern: d.pattern, mode: d.mode, monitorDefault: d.monitorDefault, ignore: d.ignore, builtin };
}

export type RootProblem = "name" | "taken" | "path" | "overlap" | "airctl" | "ignore" | "count";

const within = (parent: string, p: string) => p === parent || p.startsWith(parent.endsWith("/") ? parent : parent + "/");

/** 草稿的即时校验（后端 layout.CheckRoots 的规则，最终以服务端为准）；others 是其余的根 */
export function rootProblem(d: RootDraft, others: readonly ServiceRoot[], base: string): RootProblem | null {
  if (!rootNameOk(d.name)) return "name";
  if (others.some((o) => o.name === d.name)) return "taken";
  const path = d.mode === "managed" ? base + "/" + d.name : d.path;
  if (!/^\/./.test(path) || path.endsWith("/") || path.includes("//") || /(^|\/)\.\.?(\/|$)/.test(path)) return "path";
  if (base && (within(base + "/.airctl", path) || within(path, base + "/.airctl") || path === base)) return "airctl";
  if (others.some((o) => within(o.path, path) || within(path, o.path))) return "overlap";
  if (d.ignore.length > MAX_IGNORE || d.ignore.some((p) => !p || p.includes("/"))) return "ignore";
  return null;
}
