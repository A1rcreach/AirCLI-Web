import type { BadgeTone } from "../../components/base/Badge";
import type { ExtDiskUse } from "../../contract/contract";
import { writeExtensions, type ExtAction } from "../../components/composite/runtime-ext";
import type { Text } from "../../contract/contract";
import type { RuntimeStatus } from "./source";

/** 运行时页认得的运行时（/runtimes/$kind 的取值，systemd 在前） */
export const RUNTIME_KINDS = ["systemd", "docker"] as const;

/** 运行时类别：按 runtime.list 的探测结果，没装的（not_installed）整类不出现；systemd 在前 */
export function installedRuntimes(status: Readonly<Record<string, RuntimeStatus>>): string[] {
  const order: readonly string[] = RUNTIME_KINDS;
  const rank = (k: string) => (order.includes(k) ? order.indexOf(k) : order.length);
  return Object.keys(status)
    .filter((k) => status[k]?.state !== "not_installed")
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

/** 运行时状态的徽标色：就绪绿、停着黄、连不上红，其余中性 */
export function runtimeTone(state: string): BadgeTone {
  return state === "ready" ? "success" : state === "stopped" ? "warning" : state === "unreachable" ? "danger" : "neutral";
}

/** 运行时四态各自有文案；后端新增的状态原样显示 */
export const RUNTIME_STATES = ["ready", "stopped", "unreachable", "not_installed"] as const;

/** 各运行时的官方安装文档（未安装时给链接，不提供安装按钮） */
export const INSTALL_DOCS: Readonly<Record<string, string>> = {
  systemd: "https://systemd.io/",
  docker: "https://docs.docker.com/engine/install/",
};

/** 一组运行时扩展写动作：组名是扩展名的第一段（network、volume、image），引擎配置单独成节、不在这里 */
export interface ExtGroup {
  group: string;
  actions: readonly ExtAction[];
}

/** 不走通用动作卡片的扩展：删网络、删卷从网络与卷的清单里选（Inventory），不手输名字 */
const LISTED_EXTENSIONS: ReadonlySet<string> = new Set(["network.remove", "volume.remove"]);

/** 运行时作用域的写扩展按名字第一段分组（契约声明的顺序内：可撤销的在前、高危的在后）；engine 由引擎配置一节、清单里的删除由清单一节自己处理 */
export function runtimeExtGroups(kind: string): ExtGroup[] {
  const groups = new Map<string, ExtAction[]>();
  for (const a of writeExtensions(kind, "runtime")) {
    const group = a.name.split(".")[0] ?? a.name;
    if (group === "engine" || LISTED_EXTENSIONS.has(a.name)) continue;
    groups.set(group, [...(groups.get(group) ?? []), a]);
  }
  return [...groups].map(([group, actions]) => ({ group, actions }));
}

/** 不提供的扩展（Podman 等）：unsupported 里写了原因的不可点 */
export function unsupportedReason(status: RuntimeStatus | undefined, name: string): Text | undefined {
  const why = status?.unsupported[name];
  return why?.key ? why : undefined;
}

/** 磁盘占用一类的可回收比例（0…1） */
export function reclaimRatio(u: ExtDiskUse): number {
  return u.size > 0 ? Math.min(1, Math.max(0, u.reclaimable / u.size)) : 0;
}
