import type { CtlTransport } from "../../ctl";
import type { ServiceCreateParams, ExtKubeHistoryResult, KubeNative as WireKube, KubePod as WireKubePod, KubeRef as WireKubeRef, KubeSpec as WireKubeSpec } from "../../contract/contract";
import { panelOf } from "./ext";
import { PANEL_READERS, type PanelData } from "./panels";

export type { PanelData } from "./panels";

/** 统一相位（后端 domain/machine/phase.go 由各运行时的原生状态映射而来） */
export const PHASES = ["running", "starting", "degraded", "paused", "stopping", "stopped", "failed", "absent", "unknown"] as const;
export type Phase = (typeof PHASES)[number];

/** 通用生命周期动作：每个都是一个 service.* 写 op */
export const ACTIONS = ["start", "stop", "restart", "reload", "enable", "disable"] as const;
export type Action = (typeof ACTIONS)[number];

/** 能力描述符里的一项：现在能不能做，不能时后端写明原因 */
export interface Support {
  ok: boolean;
  reason: string;
}

/**
 * ServiceInfo.capabilities：生命周期动作与通用读（logs、logs.follow、stats），后端已按相位和记录的来源收紧；
 * ext 是运行时专有的扩展（按名字，读写都在，例如 docker 的 pause、top）现在能不能做，panels 是详情页可以有的面板 id。
 */
export interface Capabilities {
  ops: Partial<Record<Action, Support>>;
  read: Partial<Record<"logs" | "logs.follow" | "stats", Support>>;
  ext: Readonly<Record<string, Support>>;
  panels: readonly string[];
}

/** systemd 对 unit 的原生报告（native.systemd） */
export interface SystemdNative {
  loadState: string;
  loadError: string;
  activeState: string;
  subState: string;
  unitFileState: string;
  fragmentPath: string;
  dropIns: readonly string[];
  execStart: readonly string[];
  user: string;
  group: string;
  workingDir: string;
  mainPid: number;
  restarts: number;
  exitStatus: number;
  canReload: boolean;
}

export interface Desired {
  /** running / stopped / any… 后端的期望状态取值 */
  state: string;
  enabled: boolean | null;
  /** auto / apply / observe… 漂移处理策略 */
  policy: string;
}

/** Kubernetes 工作负载的身份：namespace、kind（deployment | statefulset | daemonset）、name；uid 认定是同一个对象（删了重建就变）；replicas 是 start 恢复的副本数 */
export interface Workload {
  namespace: string;
  kind: string;
  name: string;
  uid: string;
  replicas: number;
}

/** 运行时里的对象：kind 是运行时；systemd 时 unit 是 unit 名，docker 时 container 是容器名、containerId 是容器 ID，kube 时 workload 是工作负载 */
export interface RuntimeRef {
  kind: string;
  unit: string;
  container: string;
  containerId: string;
  workload: Workload | null;
}

/** Docker 对容器的原生报告（native.docker，Engine API 的 inspect） */
export interface DockerNative {
  id: string;
  name: string;
  /** created / running / paused / restarting / removing / exited / dead */
  status: string;
  health: string;
  exitCode: number;
  oomKilled: boolean;
  restartCount: number;
  /** 重启策略 */
  restart: string;
  image: string;
  imageId: string;
  startedAt: string;
  ports: readonly { containerPort: number; proto: string; hostIp: string; hostPort: number }[];
  mounts: readonly { type: string; source: string; destination: string; rw: boolean }[];
  networks: readonly string[];
  labels: Readonly<Record<string, string>>;
}

/** 工作负载的一个 Pod（waiting：容器在等什么，例如 CrashLoopBackOff） */
export interface KubePod {
  name: string;
  phase: string;
  node: string;
  ip: string;
  ready: boolean;
  restarts: number;
  waiting: string;
  startedAt: string;
}

/**
 * 集群对工作负载的原生报告（native.kube）：replicas 是它的 spec 要的副本数（DaemonSet 是该跑的节点数），
 * ready / updated / available 是控制器的计数；hpa 是管着副本数的自动伸缩器，managedBy 是让它保持收敛的 GitOps 工具，
 * helm 是 Helm 装的（之后的 helm upgrade 会盖掉 airctl 的改动）
 */
export interface KubeNative {
  uid: string;
  namespace: string;
  kind: string;
  name: string;
  replicas: number;
  ready: number;
  updated: number;
  available: number;
  generation: number;
  observedGeneration: number;
  images: readonly string[];
  selector: string;
  pods: readonly KubePod[];
  hpa: string;
  managedBy: string;
  helm: boolean;
  labels: Readonly<Record<string, string>>;
}

/** 工作负载的一个修订（history 读，新的在前）；current 是正在用的那个 */
export interface Revision {
  revision: number;
  images: readonly string[];
  created: string;
  current: boolean;
}

/** 运行时的探测结果（runtime.list，每次现探测）：not_installed 的运行时整类不显示 */
export interface RuntimeStatus {
  state: "not_installed" | "stopped" | "unreachable" | "ready" | string;
  version: string;
  endpoint: string;
  reason: string;
}

/** 服务列表的一行（service.list / service.status 的 ServiceInfo） */
export interface Service {
  name: string;
  kind: string;
  /** managed（airctl 生成）、adopted（收养的原生对象）、registered（只登记观测） */
  origin: string;
  runtime: string;
  ref: RuntimeRef;
  installed: boolean;
  revision: number;
  /** 最近一次变化（契约改动、收养、相位变化）的时间，unix 秒；0 是后端没有记录 */
  changedAt: number;
  runAs: string;
  privileged: boolean;
  phase: Phase;
  reason: string;
  systemd: SystemdNative | null;
  docker: DockerNative | null;
  kube: KubeNative | null;
  /** 守护进程问不到时没有能力描述符（相位为 unknown，原因写在 reason） */
  capabilities: Capabilities | null;
  desired: Desired | null;
  ports: readonly number[];
  dependsOn: readonly string[];
  target: string;
  note: string;
}

/** service.show：服务加契约与产物状态 */
export interface ServiceDetail {
  info: Service;
  description: string;
  monitor: { paths: readonly string[]; ports: readonly number[]; externalDeps: readonly string[] };
  /** 普通服务（不需要例外审批） */
  plain: boolean;
  approvals: readonly string[];
  artifactDigest: string;
  /** 已安装的产物落后于契约 */
  stale: boolean;
  expected: { installedDigest: string; execStart: readonly string[]; uid: number; gid: number };
}

export interface LogLine {
  /** 写入时间（Unix 微秒） */
  at: number;
  text: string;
}

/** service.logs 的一次回答：cursor 是最后一行的游标（带上它读之后的新行），cut 表示被行数或字节上限截断 */
export interface LogChunk {
  lines: readonly LogLine[];
  cursor: string;
  cut: boolean;
}

/** 读日志：给 cursor 读它之后的新行，否则给 since 读那之后的，否则读最后 tail 行 */
export interface LogQuery {
  tail?: number;
  since?: number;
  cursor?: string;
}

/** service.stats 的一次资源采样；运行时不记的计数为 -1 */
export interface Sample {
  /** 累计 CPU 时间（纳秒）；kube 没有，是 -1 */
  cpuNs: number;
  /** 当前 CPU 用量（纳核，1e9 = 一个核）；只有 kube 给，systemd 与 docker 是 -1 */
  cpuRate: number;
  memBytes: number;
  /** 0 = 没有上限 */
  memLimit: number;
  pids: number;
  ioRead: number;
  ioWrite: number;
  netRx: number;
  netTx: number;
  /** 采样时间（Unix 秒） */
  at: number;
}

/** 一个活着的进程树的快照（state.process / 进程候选）：怎么启动的、谁在跑、停它时一起停掉的后代和监听的端口。环境变量只有名字，值从不进前端 */
export interface ProcessInfo {
  pid: number;
  /** 进程启动时刻（内核 jiffies），和 pid 一起认定是同一个进程（PID 会复用） */
  start: number;
  user: string;
  group: string;
  uid: number;
  gid: number;
  exe: string;
  argv: readonly string[];
  cwd: string;
  ageSec: number;
  /** 后代进程的 PID（停进程时一起停） */
  tree: readonly number[];
  ports: readonly number[];
  stdout: string;
  stderr: string;
  envNames: readonly string[];
  /** 所属 cgroup（会话 scope 或 user.slice 之类） */
  cgroup: string;
}

/**
 * service.candidates：运行时里还没有服务登记的对象（unit、容器、工作负载、进程）；blocked 非空时不能收养。
 * observed 非空（工作负载）是观测到的它由谁管着（Argo CD、非 Helm 的 managed-by）：只能登记，收养会被后端拒绝。
 * 进程候选没有运行时引用（ref.kind 为空），身份是 process
 */
export interface Candidate {
  source: string;
  ref: RuntimeRef;
  process: ProcessInfo | null;
  summary: string;
  blocked: string;
  observed: string;
}

/**
 * 收养请求。工作负载：新建一条收养记录（UID 与副本数由后端从集群读）。unit：交给一个已创建、未安装的 managed 服务（name 与 kind 取自它）；容器：新建一条收养记录；
 * 进程：新建 managed 服务，或交给契约和进程完全一致的、已创建未安装的 managed 服务（此时不带 env）。
 * env 是进程要带进服务契约的环境变量名（只有名字）。
 */
export interface AdoptRequest {
  source: string;
  ref: RuntimeRef;
  process: { pid: number; start: number } | null;
  env: readonly string[];
  name: string;
  kind: string;
}

/** service.adopt 的回答：dry run 时是预览（不改任何东西），正式请求必须带回同一个 preview 摘要 */
export interface AdoptResult {
  message: string;
  preview: string;
  opId: string;
  /** 将记录的契约：systemd 是 unit 名；容器是容器名、完整 ID 与重启策略（读自容器，收养不改它）；工作负载是它的身份和副本数 */
  spec: { description: string; desired: Desired; dependsOn: readonly string[]; unit: string; container: string; containerId: string; restart: string; workload: Workload | null };
  /** 后端的计划步骤（意图名，按执行顺序）：先记录服务，进程收养还有写 drop-in、启用、停进程、启动 */
  steps: readonly string[];
  /** 进程收养：服务将怎样启动这个进程（命令、目录、运行身份、带进契约的环境变量名；值不进前端）；其他来源为 null */
  exec: { argv: readonly string[]; workingDir: string; user: string; group: string; envNames: readonly string[] } | null;
  /** 要被接手的进程（预览时读到的样子）；其他来源为 null */
  process: ProcessInfo | null;
  /** 后端的补充说明：停机窗口、输出去向、回滚、需要先批准等 */
  notes: readonly string[];
}

/**
 * service.create 的请求：网页新建的是 airctl 托管的 systemd 服务（airctl 渲染 unit；运行身份、重启策略、加固等照后端默认）。
 * 新建的只是契约，还没有安装；Docker 托管服务的契约（镜像、挂载等）还没有网页表单。
 */
export interface CreateRequest {
  name: string;
  kind: string;
  description: string;
  /** 启动命令的 argv：argv[0] 是绝对路径或相对服务目录 */
  argv: readonly string[];
  /** 监控关注的监听端口 */
  ports: readonly number[];
}

/** 服务模块的数据源：service.list / show / logs / stats / candidates / adopt / create / unit 与六个生命周期写 op。 */
export interface ServicesSource {
  list(signal?: AbortSignal): Promise<readonly Service[]>;
  show(name: string, signal?: AbortSignal): Promise<ServiceDetail>;
  logs(name: string, query: LogQuery, signal?: AbortSignal): Promise<LogChunk>;
  stats(name: string, signal?: AbortSignal): Promise<Sample>;
  act(name: string, action: Action): Promise<void>;
  /** 扩展写（service.ext.<运行时>.<名字>，op 来自契约的声明）；params 是那个扩展的参数（不含服务名） */
  ext(name: string, op: string, params: Readonly<Record<string, string | boolean | number>>): Promise<void>;
  /** 扩展面板的内容：读填充它的扩展，按面板种类整理（panels.ts） */
  panel(name: string, panel: string, signal?: AbortSignal): Promise<PanelData>;
  /** 工作负载的修订历史（service.ext.kube.history，新的在前）：回滚要从里面选一个修订号 */
  revisions(name: string, signal?: AbortSignal): Promise<readonly Revision[]>;
  candidates(signal?: AbortSignal): Promise<readonly Candidate[]>;
  /** dry run：只预览 */
  previewAdopt(req: AdoptRequest): Promise<AdoptResult>;
  /** 正式收养：必须带回预览摘要（后端核对，不同即拒绝） */
  adopt(req: AdoptRequest, preview: string): Promise<AdoptResult>;
  /** 新建一个托管服务的契约（service.create） */
  create(req: CreateRequest): Promise<void>;
  /** airctl 在 unit 上的 drop-in 文本（service.unit，admin-only） */
  unit(name: string, signal?: AbortSignal): Promise<{ unit: string; text: string }>;
  /** 各运行时的探测结果（runtime.list，所有登录账号可读） */
  runtimes(signal?: AbortSignal): Promise<Readonly<Record<string, RuntimeStatus>>>;
  /** 启动已安装但停着的运行时引擎（runtime.start，admin-only） */
  startRuntime(kind: string): Promise<void>;
}

interface WireSupport { ok: boolean; reason?: string }
interface WireRef { kind: string; systemd?: { unit: string }; docker?: { name: string; id: string }; kube?: WireKubeRef }
interface WireDocker { id: string; name: string; status: string; health?: string; exit_code: number; oom_killed: boolean; restart_count: number; restart: string; image: string; image_id: string; started_at: string; ports: { container_port: number; proto: string; host_ip: string; host_port: number }[] | null; mounts: { type: string; source: string; destination: string; rw: boolean }[] | null; networks: string[] | null; labels: Record<string, string> | null }
interface WireSystemd { load_state: string; load_error?: string; active_state: string; sub_state: string; unit_file_state: string; fragment_path?: string; drop_ins?: string[] | null; exec_start?: string[] | null; user?: string; group?: string; working_dir?: string; main_pid?: number; n_restarts?: number; exec_main_status?: number; can_reload: boolean }
interface WireDesired { state: string; enabled?: boolean; policy: string }
interface WireInfo { name: string; kind: string; origin: string; runtime: string; ref: WireRef; installed: boolean; revision: number; changed_at: number; run_as: string; privileged: boolean; phase?: string; reason?: string; native?: { systemd?: WireSystemd; docker?: WireDocker; kube?: WireKube }; capabilities?: { ops: Record<string, WireSupport> | null; read: Record<string, WireSupport> | null; ext: Record<string, WireSupport> | null; panels: string[] | null }; desired?: WireDesired; ports?: number[] | null; depends_on?: string[] | null; target?: string; note?: string }
interface WireProcess { process: { pid: number; start: number }; cgroup: string; user: string; group: string; uid: number; gid: number; exe: string; argv: string[] | null; cwd: string; age_sec: number; tree: number[] | null; ports: number[] | null; stdout: string; stderr: string; env_names: string[] | null }
interface WireSpec { name: string; kind: string; description: string; runtime: { kind: string; systemd?: { unit?: { name?: string }; run?: { user: string; group: string }; exec?: { argv: string[] | null; working_dir: string; env: Record<string, string> | null } }; docker?: { container: string; id: string; restart: string }; kube?: WireKubeSpec }; monitor: { paths: string[] | null; ports: number[] | null; external_deps: string[] | null }; desired: WireDesired; depends_on: string[] | null }
interface WireShow { info: WireInfo; spec: WireSpec; plain: boolean; approvals: string[] | null; artifact_digest?: string; stale: boolean; expected: { installed_digest?: string; exec_start?: string[] | null; uid: number; gid: number } }
interface WireSample { cpu_ns: number; cpu_rate: number; mem_bytes: number; mem_limit: number; pids: number; io_read: number; io_write: number; net_rx: number; net_tx: number; at: number }
interface WireAdopt { op_id?: string; message: string; preview: string; spec: WireSpec; process?: WireProcess; notes?: string[] | null; steps: string[] | null }

const isPhase = (p: string | undefined): p is Phase => (PHASES as readonly string[]).includes(p ?? "");
const support = (w: WireSupport): Support => ({ ok: w.ok, reason: w.reason ?? "" });
const pick = <K extends string>(m: Record<string, WireSupport> | null | undefined, keys: readonly K[]): Partial<Record<K, Support>> => {
  const out: Partial<Record<K, Support>> = {};
  for (const k of keys) {
    const v = m?.[k];
    if (v) out[k] = support(v);
  }
  return out;
};
const toWorkload = (k: WireKubeRef | WireKubeSpec): Workload => ({ namespace: k.namespace, kind: k.kind, name: k.name, uid: k.uid, replicas: k.replicas });
const toRef = (r: WireRef): RuntimeRef => ({ kind: r.kind, unit: r.systemd?.unit ?? "", container: r.docker?.name ?? "", containerId: r.docker?.id ?? "", workload: r.kube ? toWorkload(r.kube) : null });
const toPod = (p: WireKubePod): KubePod => ({ name: p.name, phase: p.phase, node: p.node, ip: p.ip, ready: p.ready, restarts: p.restarts, waiting: p.waiting ?? "", startedAt: p.started_at });
const toKube = (k: WireKube): KubeNative => ({
  uid: k.uid, namespace: k.namespace, kind: k.kind, name: k.name, replicas: k.replicas, ready: k.ready, updated: k.updated, available: k.available, generation: k.generation, observedGeneration: k.observed_generation,
  images: k.images ?? [], selector: k.selector, pods: (k.pods ?? []).map(toPod), hpa: k.hpa ?? "", managedBy: k.managed_by ?? "", helm: k.helm, labels: k.labels ?? {},
});
const toRevision = (r: ExtKubeHistoryResult["revisions"][number]): Revision => ({ revision: r.revision, images: r.images ?? [], created: r.created, current: r.current });
const toDocker = (d: WireDocker): DockerNative => ({
  id: d.id, name: d.name, status: d.status, health: d.health ?? "", exitCode: d.exit_code, oomKilled: d.oom_killed, restartCount: d.restart_count, restart: d.restart, image: d.image, imageId: d.image_id, startedAt: d.started_at,
  ports: (d.ports ?? []).map((p) => ({ containerPort: p.container_port, proto: p.proto, hostIp: p.host_ip, hostPort: p.host_port })),
  mounts: d.mounts ?? [], networks: d.networks ?? [], labels: d.labels ?? {},
});
const toDesired = (d: WireDesired): Desired => ({ state: d.state, enabled: d.enabled ?? null, policy: d.policy });
const toSystemd = (s: WireSystemd): SystemdNative => ({
  loadState: s.load_state, loadError: s.load_error ?? "", activeState: s.active_state, subState: s.sub_state, unitFileState: s.unit_file_state,
  fragmentPath: s.fragment_path ?? "", dropIns: s.drop_ins ?? [], execStart: s.exec_start ?? [], user: s.user ?? "", group: s.group ?? "", workingDir: s.working_dir ?? "",
  mainPid: s.main_pid ?? 0, restarts: s.n_restarts ?? 0, exitStatus: s.exec_main_status ?? 0, canReload: s.can_reload,
});
const toService = (w: WireInfo): Service => ({
  name: w.name, kind: w.kind, origin: w.origin, runtime: w.runtime, ref: toRef(w.ref), installed: w.installed, revision: w.revision, changedAt: w.changed_at, runAs: w.run_as, privileged: w.privileged,
  phase: isPhase(w.phase) ? w.phase : "unknown", reason: w.reason ?? "",
  systemd: w.native?.systemd ? toSystemd(w.native.systemd) : null,
  docker: w.native?.docker ? toDocker(w.native.docker) : null,
  kube: w.native?.kube ? toKube(w.native.kube) : null,
  capabilities: w.capabilities ? { ops: pick(w.capabilities.ops, ACTIONS), read: pick(w.capabilities.read, ["logs", "logs.follow", "stats"] as const), ext: Object.fromEntries(Object.entries(w.capabilities.ext ?? {}).map(([k, v]) => [k, support(v)])), panels: w.capabilities.panels ?? [] } : null,
  desired: w.desired ? toDesired(w.desired) : null,
  ports: w.ports ?? [], dependsOn: w.depends_on ?? [], target: w.target ?? "", note: w.note ?? "",
});
const toSample = (s: WireSample): Sample => ({ cpuNs: s.cpu_ns, cpuRate: s.cpu_rate, memBytes: s.mem_bytes, memLimit: s.mem_limit, pids: s.pids, ioRead: s.io_read, ioWrite: s.io_write, netRx: s.net_rx, netTx: s.net_tx, at: s.at });
const toProcess = (p: WireProcess): ProcessInfo => ({
  pid: p.process.pid, start: p.process.start, user: p.user, group: p.group, uid: p.uid, gid: p.gid, exe: p.exe, argv: p.argv ?? [], cwd: p.cwd, ageSec: p.age_sec,
  tree: p.tree ?? [], ports: p.ports ?? [], stdout: p.stdout, stderr: p.stderr, envNames: p.env_names ?? [], cgroup: p.cgroup,
});
const toAdopt = (w: WireAdopt): AdoptResult => ({
  message: w.message, preview: w.preview, opId: w.op_id ?? "",
  spec: { description: w.spec.description, desired: toDesired(w.spec.desired), dependsOn: w.spec.depends_on ?? [], unit: w.spec.runtime.systemd?.unit?.name ?? "", container: w.spec.runtime.docker?.container ?? "", containerId: w.spec.runtime.docker?.id ?? "", restart: w.spec.runtime.docker?.restart ?? "", workload: w.spec.runtime.kube ? toWorkload(w.spec.runtime.kube) : null },
  // 契约里的 env 是 名字 → <redacted>（后端预览不带值）：只要名字
  exec: w.process && w.spec.runtime.systemd?.exec ? { argv: w.spec.runtime.systemd.exec.argv ?? [], workingDir: w.spec.runtime.systemd.exec.working_dir, user: w.spec.runtime.systemd.run?.user ?? "", group: w.spec.runtime.systemd.run?.group ?? "", envNames: Object.keys(w.spec.runtime.systemd.exec.env ?? {}).sort() } : null,
  process: w.process ? toProcess(w.process) : null,
  notes: w.notes ?? [],
  steps: w.steps ?? [],
});
const wireRef = (r: RuntimeRef): WireRef =>
  r.kind === "systemd" ? { kind: r.kind, systemd: { unit: r.unit } } : r.kind === "docker" ? { kind: r.kind, docker: { name: r.container, id: r.containerId } } : r.kind === "kube" && r.workload ? { kind: r.kind, kube: r.workload } : { kind: r.kind };

/** 空串、空表的字段交给后端补默认值（运行身份、工作目录、重启策略、加固、期望状态与策略） */
const createParams = (r: CreateRequest): ServiceCreateParams => ({
  name: r.name,
  kind: r.kind,
  description: r.description,
  runtime: { kind: "systemd", systemd: { run: { user: "", group: "" }, exec: { argv: [...r.argv], working_dir: "", env: {}, env_paths: {} }, unit: { name: "", restart: "", restart_sec: 0, hardening: "", read_write_paths: [] }, credentials: [] } },
  monitor: { paths: [], ports: [...r.ports], external_deps: [] },
  desired: { state: "", policy: "" },
  depends_on: [],
});

export function createCtlServicesSource(transport: CtlTransport): ServicesSource {
  const read = async <T>(op: string, params: object, signal?: AbortSignal) => (await transport.call<T>(op, params, { signal })).result;
  const adopt = async (req: AdoptRequest, dryRun: boolean, preview: string) =>
    toAdopt((await transport.call<WireAdopt>("service.adopt", { source: req.source, ref: wireRef(req.ref), process: req.process ? { pid: req.process.pid, start: req.process.start } : undefined, env: req.env.length ? req.env : undefined, name: req.name, kind: req.kind, dry_run: dryRun, preview })).result);
  return {
    list: async (signal) => ((await read<{ services: WireInfo[] | null }>("service.list", {}, signal)).services ?? []).map(toService),
    async show(name, signal) {
      const r = await read<WireShow>("service.show", { name }, signal);
      return {
        info: toService(r.info), description: r.spec.description,
        monitor: { paths: r.spec.monitor.paths ?? [], ports: r.spec.monitor.ports ?? [], externalDeps: r.spec.monitor.external_deps ?? [] },
        plain: r.plain, approvals: r.approvals ?? [], artifactDigest: r.artifact_digest ?? "", stale: r.stale,
        expected: { installedDigest: r.expected.installed_digest ?? "", execStart: r.expected.exec_start ?? [], uid: r.expected.uid, gid: r.expected.gid },
      };
    },
    async logs(name, q, signal) {
      const r = await read<{ lines: { at: number; text: string }[] | null; cursor: string; cut: boolean }>("service.logs", { name, tail: q.tail ?? 0, since: q.since ?? 0, cursor: q.cursor ?? "" }, signal);
      return { lines: r.lines ?? [], cursor: r.cursor, cut: r.cut };
    },
    stats: async (name, signal) => toSample(await read<WireSample>("service.stats", { name }, signal)),
    create: async (req) => void (await transport.call("service.create", createParams(req))),
    act: async (name, action) => void (await transport.call("service." + action, { name })),
    ext: async (name, op, params) => void (await transport.call(op, { name, ...params })),
    async panel(name, id, signal) {
      const p = panelOf(id);
      const reader = p && PANEL_READERS[p.readOp];
      if (!p || !reader) throw new Error("unknown panel " + id);
      return reader(await read<never>(p.readOp, { name }, signal));
    },
    revisions: async (name, signal) => ((await read<ExtKubeHistoryResult>("service.ext.kube.history", { name }, signal)).revisions ?? []).map(toRevision),
    candidates: async (signal) => ((await read<{ candidates: { source: string; ref: WireRef; process?: WireProcess; summary: string; blocked?: string; observed?: string }[] | null }>("service.candidates", {}, signal)).candidates ?? []).map((c) => ({ source: c.source, ref: toRef(c.ref), process: c.process ? toProcess(c.process) : null, summary: c.summary, blocked: c.blocked ?? "", observed: c.observed ?? "" })),
    previewAdopt: (req) => adopt(req, true, ""),
    adopt: (req, preview) => adopt(req, false, preview),
    unit: (name, signal) => read<{ unit: string; text: string }>("service.unit", { name }, signal),
    async runtimes(signal) {
      const r = await read<{ runtimes: Record<string, { state: string; version?: string; endpoint?: string; reason?: string }> | null }>("runtime.list", {}, signal);
      return Object.fromEntries(Object.entries(r.runtimes ?? {}).map(([k, v]) => [k, { state: v.state, version: v.version ?? "", endpoint: v.endpoint ?? "", reason: v.reason ?? "" }]));
    },
    startRuntime: async (kind) => void (await transport.call("runtime.start", { runtime: kind })),
  };
}
