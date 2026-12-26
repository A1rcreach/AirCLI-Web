import type { ControlTransport, ExtOpName } from "../../control";
import type { DockerInventory, ExtDFResult, ExtEnginePreviewResult, ExtEngineShowResult, Text } from "../../contract/contract";
import type { ExtArgs } from "../../components/composite/runtime-ext";

/**
 * 运行时的探测结果（runtime.list，每次现探测）：not_installed 的运行时整类不显示。
 * flavor 是 docker 运行时背后真正的引擎（docker | podman，其余运行时为空）；
 * unsupported 是这个引擎不提供的运行时扩展（扩展名 → 原因），对应的动作置灰并写原因。
 */
export interface RuntimeStatus {
  state: "not_installed" | "stopped" | "unreachable" | "ready" | string;
  version: string;
  endpoint: string;
  reason: Text;
  flavor: string;
  unsupported: Readonly<Record<string, Text>>;
}

/** Docker 引擎配置（daemon.json 的白名单部分，契约 ExtEngineConfig）及其文件、白名单外的键 */
export type EngineShow = ExtEngineShowResult;
/** 预演：逐项改动、要不要重启引擎、后端的警告（文案键 + 参数） */
export type EnginePreview = ExtEnginePreviewResult;
/** docker system df：镜像、容器、卷、构建缓存的数量、在用数、大小与可回收 */
export type DiskUsage = ExtDFResult;

/** 运行时数据源：runtime.list / runtime.start 与运行时作用域的扩展（runtime.ext.<运行时>.*） */
export interface RuntimesSource {
  list(signal?: AbortSignal): Promise<Readonly<Record<string, RuntimeStatus>>>;
  /** 启动已安装但停着的运行时引擎（runtime.start，admin-only） */
  start(kind: string): Promise<void>;
  /** 运行时作用域的扩展写（op 来自契约的声明）；args 是那个扩展的参数 */
  ext(op: ExtOpName, args: ExtArgs): Promise<void>;
  /** 磁盘占用（runtime.ext.docker.df，面板 docker.disk） */
  disk(signal?: AbortSignal): Promise<DiskUsage>;
  /** 网络与卷的清单（runtime.docker.inventory，admin-only）：每项带使用它的容器名；删除网络、删除卷从这里选 */
  inventory(signal?: AbortSignal): Promise<DockerInventory>;
  /** 引擎配置（runtime.ext.docker.engine.show，面板 docker.engine，admin-only） */
  engine(signal?: AbortSignal): Promise<EngineShow>;
  /** 预演引擎配置（runtime.ext.docker.engine.preview，参数与 engine.set 相同；不改任何东西） */
  previewEngine(args: ExtArgs, signal?: AbortSignal): Promise<EnginePreview>;
}

export function createControlRuntimesSource(transport: ControlTransport): RuntimesSource {

  return {
    async list(signal) {
      const r = (await transport.call("runtime.list", {}, { signal })).result;
      return Object.fromEntries(Object.entries(r.runtimes ?? {}).map(([k, v]) => [k, { state: v.state, version: v.version ?? "", endpoint: v.endpoint ?? "", reason: v.reason?.key ? v.reason : { key: "" }, flavor: v.flavor ?? "", unsupported: v.unsupported ?? {} }]));
    },
    start: async (kind) => void (await transport.call("runtime.start", { runtime: kind })),
    ext: async (op, args) => void (await transport.callExt(op, args)),
    disk: async (signal) => (await transport.call("runtime.ext.docker.df", {}, { signal })).result,
    inventory: async (signal) => (await transport.call("runtime.docker.inventory", {}, { signal })).result,
    async engine(signal) {
      const r = (await transport.call("runtime.ext.docker.engine.show", {}, { signal })).result;
      return { ...r, other: r.other ?? [] };
    },
    async previewEngine(args, signal) {
      const r = (await transport.callExt("runtime.ext.docker.engine.preview", args, { signal })).result;
      return { ...r, changes: r.changes ?? [] };
    },
  };
}

declare module "../../ports/sources-context" {
  interface AppSourceRegistry {
    runtimes: RuntimesSource;
  }
}
