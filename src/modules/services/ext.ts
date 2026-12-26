import { panels } from "../../contract/catalog/panels";
import type { Text } from "../../contract/contract";
import { writeExtensions, type ExtAction } from "../../domain-ui/runtime-ext";
import { panelOf, type ServicePanel } from "./panels";
import type { Service } from "./source";

export {
  checkParam,
  extensionOf,
  initialParams,
  paramSourceOp,
  pickOptions,
  writeExtensions,
  type ExtAction,
  type ExtArgs,
  type ExtParam,
  type ExtensionDescriptor,
  type ParamCheck,
  type ParamFrom,
  type ParamValue,
} from "../../domain-ui/runtime-ext";

type PanelDescriptor = (typeof panels)[number];
const PANELS: readonly PanelDescriptor[] = panels;

/** 服务现状里可作参数初值的那份：运行时的原生报告（native.<运行时>），没有时为空 */
export function currentOf(s: Service): Readonly<Record<string, unknown>> {
  const native = s.runtime === "systemd" ? s.systemd : s.runtime === "docker" ? s.docker : null;
  return native ? { ...native } : {};
}

/**
 * 服务现在能做的扩展写动作：后端能力描述符的 ext 里有的、契约声明为服务作用域的写。
 * 顺序：可撤销的在前，高危的在后，同级按名字。能力描述符里没有的（别的运行时的、只给 airctl 自己计划用的）不出现。
 */
export function extActions(s: Service): ExtAction[] {
  const ext = s.capabilities?.ext ?? {};
  return writeExtensions(s.runtime, "service").filter((a) => a.name in ext);
}

/** 服务详情的扩展面板：后端能力描述符的 panels 里列的，且前端认得它的种类、也认得它的读的结果（panels.ts） */
export function servicePanels(s: Service): ServicePanel[] {
  return (s.capabilities?.panels ?? []).map(panelOf).filter((p): p is ServicePanel => p !== null);
}

/** 面板读的能力：capabilities.ext 里填充它的那个扩展读 */
export function panelRead(s: Service, id: string): { ok: boolean; reason: Text } {
  const read = PANELS.find((x) => x.id === id)?.read;
  const sup = read ? s.capabilities?.ext[read] : undefined;
  return sup ?? { ok: false, reason: { key: "" } };
}
