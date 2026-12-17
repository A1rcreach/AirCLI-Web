import type { Action, AdoptRequest, AdoptResult, ComposeNative, Candidate, CandidateRuntime, Capabilities, KubeNative, LogChunk, LogLine, Phase, ProcessInfo, Sample, RuntimeRef, DockerNative, Service, ServiceDetail, ServicesSource, Support, SystemdNative, TerminalEnd, TerminalEvents, TerminalSession, Workload } from "./source";
import { ControlError } from "../../control";
import { refName } from "./model";
import type { PanelData } from "./source";
import { pickOptions, type ParamFrom } from "./ext";
import type { OpName } from "../../control";
import type { BackupArchive, ComposeSetParams, ComposeVersionResult, ExecParams, ServiceCreateParams, ServiceSpec, ServiceUpdateParams, ServiceTemplate } from "../../contract/contract";

/** 内置模板（与后端 control/domain/service/templates.go 同样的三份数据）：nginx 对外 8080，其余只绑 127.0.0.1；数据放服务目录下的 bind 挂载 */
const tplSpec = (name: string, description: string, image: string, listenPorts: number[], docker: { ports: { container: number; host: number; proto: string; host_ip?: string }[]; mounts: { type: string; source: string; target: string; read_only?: boolean }[]; command?: string[] }): ServiceTemplate => ({
  id: name,
  description,
  spec: { name: "", home: "services", description: "", runtime: { kind: "docker", docker: { container: "", id: "", restart: "unless-stopped", image, ...docker } }, listen_ports: listenPorts, desired: { state: "running", policy: "report" }, depends_on: [] },
});
export const TEMPLATES: readonly ServiceTemplate[] = [
  tplSpec("nginx", "static web site: nginx serving the service's html directory on port 8080", "nginx:1.27", [], { ports: [{ container: 80, host: 8080, proto: "tcp" }], mounts: [{ type: "bind", source: "html", target: "/usr/share/nginx/html", read_only: true }] }),
  tplSpec("redis", "redis 7 for local clients (127.0.0.1:6379), append-only data in the service's data directory", "redis:7", [], { ports: [{ container: 6379, host: 6379, proto: "tcp", host_ip: "127.0.0.1" }], mounts: [{ type: "bind", source: "data", target: "/data" }], command: ["redis-server", "--appendonly", "yes"] }),
  tplSpec("registry", "private image registry (127.0.0.1:5000), images in the service's data directory", "registry:2", [], { ports: [{ container: 5000, host: 5000, proto: "tcp", host_ip: "127.0.0.1" }], mounts: [{ type: "bind", source: "data", target: "/var/lib/registry" }] }),
];

const yes: Support = { ok: true, reason: "" };
const no = (reason: string): Support => ({ ok: false, reason });

/** 与后端能力描述符同一张表：动作 × 相位（开机启动与相位无关） */
export function capabilitiesFor(phase: Phase, opts: { canReload?: boolean; stats?: boolean } = {}): Capabilities {
  const when = (ok: boolean, why: string) => (ok ? yes : no(why));
  return {
    ops: {
      start: when(phase === "stopped" || phase === "failed", "the service is " + phase),
      stop: when(phase === "running" || phase === "starting" || phase === "degraded" || phase === "paused", "the service is " + phase),
      restart: when(phase === "running" || phase === "degraded" || phase === "failed", "the service is " + phase),
      reload: opts.canReload === false ? no("the unit has no reload command (ExecReload=)") : when(phase === "running", "the service is " + phase),
      enable: yes,
      disable: yes,
    },
    read: { logs: yes, "logs.follow": yes, stats: opts.stats === false ? no("resource samples exist only for .service units") : yes },
    ext: {},
    panels: [],
  };
}

export function systemdNative(p: Partial<SystemdNative> = {}): SystemdNative {
  return {
    loadState: "loaded", loadError: "", activeState: "active", subState: "running", unitFileState: "enabled", fragmentPath: "/etc/systemd/system/web.service",
    dropIns: [], execStart: ["/usr/local/bin/web --listen 127.0.0.1:8080"], user: "web", group: "web", workingDir: "/srv/web",
    mainPid: 4242, restarts: 0, exitStatus: 0, canReload: true, ...p,
  };
}

export const unitRef = (unit: string): RuntimeRef => ({ kind: "systemd", unit, container: "", containerId: "", project: "", workload: null });
export const containerRef = (container: string, containerId = container + "0123456789ab"): RuntimeRef => ({ kind: "docker", unit: "", container, containerId, project: "", workload: null });
export const composeRef = (project: string): RuntimeRef => ({ kind: "docker", unit: "", container: "", containerId: "", project, workload: null });
export const workloadOf = (name: string, p: Partial<Workload> = {}): Workload => ({ namespace: "default", kind: "deployment", name, uid: "7c1d9e52-" + name, replicas: 3, ...p });
export const workloadRef = (name: string, p: Partial<Workload> = {}): RuntimeRef => ({ kind: "kube", unit: "", container: "", containerId: "", project: "", workload: workloadOf(name, p) });

/**
 * 容器能力表照后端 docker.Describe：启动、停止、重启看容器状态；没有 reload；
 * 开机启动是重启策略（enable 设 unless-stopped，disable 设 no，已经是那样时不可点）；扩展（pause、kill、top……）看容器状态。
 */
export const NO_RELOAD = "a container has no reload (a signal is not one)";
const FROM: Record<"start" | "stop" | "restart", readonly string[]> = { start: ["created", "exited"], stop: ["running", "restarting", "paused"], restart: ["running", "exited"] };
export function containerCapabilities(status: string, restart = "unless-stopped"): Capabilities {
  const by = (a: keyof typeof FROM) => (FROM[a].includes(status) ? yes : no("not while the container is " + status));
  const notStatus = no("not while the container is " + status);
  const remove = status !== "removing" ? yes : notStatus;
  return {
    ops: {
      start: by("start"), stop: by("stop"), restart: by("restart"), reload: no(NO_RELOAD),
      enable: restart === "no" ? yes : no("the engine restarts the container already (restart policy " + restart + ")"),
      disable: restart === "no" ? no("the engine does not restart the container (restart policy no)") : yes,
    },
    read: { logs: yes, "logs.follow": yes, stats: status === "running" ? yes : no("the container is not running") },
    ext: {
      pause: status === "running" ? yes : notStatus,
      unpause: status === "paused" ? yes : notStatus,
      kill: ["running", "paused", "restarting"].includes(status) ? yes : notStatus,
      top: status === "running" ? yes : no("the container is not running"),
      "logs.export": yes,
      "logs.clear": yes,
      remove,
      purge: remove,
      recreate: status !== "removing" && status !== "dead" ? yes : notStatus,
      "network.connect": yes,
      "network.disconnect": yes,
      "image.check": yes,
      "backup.list": yes,
      exec: status === "running" ? yes : no("the container is not running"),
    },
    panels: ["docker.top", "docker.logs", "docker.terminal"],
  };
}

export function dockerNative(p: Partial<DockerNative> = {}): DockerNative {
  return {
    id: "3f2a9c1d0b7e", name: "grafana", status: "running", health: "healthy", exitCode: 0, oomKilled: false, restartCount: 0, restart: "unless-stopped", image: "grafana/grafana:11.3.0", imageId: "sha256:" + "ab".repeat(32), startedAt: "2026-12-15T08:00:00Z",
    ports: [{ containerPort: 3000, proto: "tcp", hostIp: "127.0.0.1", hostPort: 3001 }], mounts: [{ type: "volume", source: "grafana-data", destination: "/var/lib/grafana", rw: true }], networks: ["bridge"], labels: {}, ...p,
  };
}

/** 收养的容器服务（origin adopted，运行时 docker）；origin 传 registered 就是只登记的 */
export function containerService(p: Partial<Service> & { status?: string } = {}): Service {
  const { status = "running", ...rest } = p;
  const name = rest.name ?? "grafana";
  return service({ name, home: "", origin: "adopted", runtime: "docker", ref: containerRef(name), systemd: null, docker: dockerNative({ name, status }), capabilities: containerCapabilities(status, rest.docker?.restart), phase: status === "running" ? "running" : "stopped", ...rest });
}

/** compose 项目的成员（服务名、容器名、状态）：默认 web 与 db 都在跑 */
export function composeNative(project = "shop", members: readonly { service: string; status: string }[] = [{ service: "db", status: "running" }, { service: "web", status: "running" }]): ComposeNative {
  return {
    project, workingDir: "/srv/" + project, configFiles: ["/srv/" + project + "/compose.yaml"],
    members: members.map((m, i) => ({ service: m.service, name: project + "-" + m.service + "-1", id: (i + 1) + "a2b3c4d5e6f7", status: m.status, health: "", exitCode: m.status === "running" ? 0 : 137, image: m.service === "db" ? "postgres:16" : "nginx:1.27" })),
  };
}

/** compose 项目的能力表照后端：组的 start / stop / restart 按成员状态，enable / disable / reload 恒灰；容器自身的扩展恒灰 */
export const ACT_ON_ONE = "act on one container by adopting it";
export function composeCapabilities(c: ComposeNative, podman = false): Capabilities {
  const running = c.members.filter((m) => m.status === "running").length;
  const files = podman ? no("podman: podman-compose projects are read-only") : yes;
  return {
    ops: {
      start: running < c.members.length ? yes : no("every member is running"),
      stop: running > 0 ? yes : no("no member is running"),
      restart: c.members.length ? yes : no("the project has no members"),
      reload: no("a compose project has no reload"),
      enable: no("the restart policy belongs to the compose file"),
      disable: no("the restart policy belongs to the compose file"),
    },
    read: { logs: yes, "logs.follow": yes, stats: running ? yes : no("no member is running") },
    ext: { "compose.show": yes, "compose.files": yes, "compose.rebuild": files, pause: no(ACT_ON_ONE), kill: no(ACT_ON_ONE), exec: no(ACT_ON_ONE) },
    panels: ["docker.compose"],
  };
}

/** compose 项目服务（ref.project）：origin adopted 可写文件，registered 只读 */
export function composeService(p: Partial<Service> & { project?: string; members?: readonly { service: string; status: string }[] } = {}): Service {
  const { project = "shop", members, ...rest } = p;
  const c = composeNative(project, members);
  const running = c.members.filter((m) => m.status === "running").length;
  return service({ name: rest.name ?? project, home: "", origin: "adopted", runtime: "docker", ref: composeRef(project), systemd: null, compose: c, capabilities: composeCapabilities(c), phase: running === c.members.length ? "running" : running ? "degraded" : "stopped", ports: [], ...rest });
}

export function kubeNative(p: Partial<KubeNative> = {}): KubeNative {
  const name = p.name ?? "web";
  const replicas = p.replicas ?? 3;
  return {
    uid: "7c1d9e52-" + name, namespace: "default", kind: "deployment", name, replicas, ready: replicas, updated: replicas, available: replicas, generation: 5, observedGeneration: 5,
    images: ["registry.example/" + name + ":1.4.2"], selector: "app=" + name,
    pods: Array.from({ length: replicas }, (_, i) => ({ name: name + "-6d8f7c9b5-" + "abcde"[i % 5] + "x2k" + i, phase: "Running", node: "node-" + (1 + (i % 2)), ip: "10.42.0." + (10 + i), ready: true, restarts: 0, waiting: "", startedAt: "2026-12-15T08:00:00Z" })),
    hpa: "", managedBy: "", helm: false, labels: { app: name }, ...p,
  };
}

/**
 * 工作负载能力表照后端 kube.Describe：start 只在副本数为 0 时、stop 在有副本时、restart 在有副本时；没有 reload，也没有开机启动；
 * 有 HPA 的和 DaemonSet 不能启动、停止或缩放（副本数不归 airctl 管）；扩展 scale 同理，hpa 只在有 HPA 时，rollout.undo 只限 Deployment。
 */
export function kubeCapabilities(k: KubeNative): Capabilities {
  const unscalable = k.kind === "daemonset" ? "a DaemonSet has no replica count to set" : k.hpa ? "the replicas are managed by the HPA " + k.hpa : "";
  const stopped = k.replicas === 0;
  const lifecycle = (ok: boolean, why: string) => (unscalable ? no(unscalable) : ok ? yes : no(why));
  return {
    ops: {
      start: lifecycle(stopped, "the workload already has " + k.replicas + " replicas"),
      stop: lifecycle(!stopped, "the workload has no replicas"),
      restart: stopped ? no("the workload has no replicas") : yes,
      reload: no("a workload has no reload"),
      enable: no("a workload has no boot policy"),
      disable: no("a workload has no boot policy"),
    },
    read: { logs: yes, "logs.follow": yes, stats: stopped ? no("the workload has no running pods") : yes },
    ext: {
      scale: unscalable ? no(unscalable) : yes,
      pods: yes,
      related: yes,
      hpa: k.hpa ? yes : no("the workload has no HPA"),
      history: k.kind === "deployment" || k.kind === "statefulset" || k.kind === "daemonset" ? yes : no("no revision history"),
      "rollout.undo": k.kind === "deployment" ? yes : no("only a Deployment can be rolled back"),
    },
    panels: ["kube.pods", "kube.related", "kube.hpa", "kube.history"],
  };
}

/** 登记或收养的工作负载服务（运行时 kube）；replicas 是集群里现在的副本数 */
export function kubeService(p: Partial<Service> & { native?: Partial<KubeNative> } = {}): Service {
  const { native, ...rest } = p;
  const name = rest.name ?? native?.name ?? "web";
  const k = kubeNative({ name, ...native });
  const phase: Phase = k.replicas === 0 ? "stopped" : k.ready < k.replicas ? "degraded" : "running";
  return service({
    name, home: "", origin: "adopted", runtime: "kube", ref: workloadRef(k.name, { namespace: k.namespace, kind: k.kind, uid: k.uid, replicas: Math.max(1, k.replicas) }), systemd: null, docker: null, kube: k,
    capabilities: kubeCapabilities(k), phase, desired: { state: "running", enabled: null, policy: "observe" }, ports: [], ...rest,
  });
}

/**
 * 记录本身排除的生命周期操作（后端 lifecycleRefusal）：只登记的服务 airctl 从不改它，未安装的 managed 服务还没有东西可管。
 * 后端把它折进 ServiceInfo.capabilities：所有生命周期操作不可用，原因就是这句；读操作照运行时的。
 */
export function lifecycleRefusal(s: Pick<Service, "name" | "origin" | "installed">): string {
  if (s.origin === "registered") return "service " + s.name + " is registered; AirCreach never changes it";
  if (s.origin === "managed" && !s.installed) return "service " + s.name + " is not installed";
  return "";
}

/** docker 扩展里的读（其余都是写）和换掉对象的写（后端 api.Extensions） */
const EXT_READS = ["top", "logs.export", "pods", "related", "hpa", "history", "image.check", "backup.list", "compose.show", "compose.files"];
const EXT_REPLACES = ["remove", "purge", "recreate"];

/** 把记录的来源折进运行时的能力表，和后端 capabilities() 一样：生命周期与扩展写按来源排除，读保留；受管容器的换掉对象的扩展用 install/uninstall */
export function foldOrigin(s: Pick<Service, "name" | "origin" | "installed" | "runtime">, caps: Capabilities): Capabilities {
  const why = lifecycleRefusal(s);
  const managed = "service " + s.name + " is managed by AirCreach: service uninstall removes its container, service install creates it";
  const ext = Object.fromEntries(
    Object.entries(caps.ext).map(([name, sup]) => {
      const read = EXT_READS.includes(name);
      if (why && (!read || (s.origin === "managed" && !s.installed))) return [name, no(why)];
      if (s.origin === "managed" && s.runtime === "docker" && EXT_REPLACES.includes(name)) return [name, no(managed)];
      return [name, sup];
    }),
  );
  return { ops: why ? Object.fromEntries(Object.keys(caps.ops).map((op) => [op, no(why)])) : caps.ops, read: caps.read, ext, panels: caps.panels };
}

export function service(p: Partial<Service> = {}): Service {
  const phase = p.phase ?? "running";
  const name = p.name ?? "web";
  const s: Service = {
    name, home: "services", group: "", auto: false, pinned: false, origin: "managed", runtime: "systemd", ref: unitRef("airctl-" + name + ".service"), installed: true, revision: 3, changedAt: 1_766_000_000, runAs: name, privileged: false,
    phase, reason: "", systemd: systemdNative(), docker: null, compose: null, kube: null, capabilities: capabilitiesFor(phase), desired: { state: "running", enabled: true, policy: "auto" },
    ports: [8080], dependsOn: [], target: "", note: "", ...p,
  };
  return { ...s, capabilities: s.capabilities && foldOrigin(s, s.capabilities) };
}

/** 测试用的最小契约：只够 service.update 带回 */
export function serviceSpec(name: string, p: Partial<ServiceSpec> = {}): ServiceSpec {
  return {
    name,
    home: p.home ?? "services",
    ...(p.group ? { group: p.group } : {}),
    description: p.description ?? name + " service",
    runtime: p.runtime ?? { kind: "systemd", systemd: { run: { user: "app", group: "app" }, exec: { argv: ["/bin/true"], working_dir: "", env: {}, env_paths: {} }, unit: { name: "airctl-" + name + ".service", restart: "on-failure", restart_sec: 5, hardening: "", read_write_paths: [] }, credentials: [] } },
    listen_ports: p.listen_ports ?? [],
    desired: p.desired ?? { state: "running", policy: "auto" },
    depends_on: p.depends_on ?? [],
  };
}
export function serviceDetail(info: Service, p: Partial<ServiceDetail> = {}): ServiceDetail {
  return {
    info, description: info.name + " service", spec: serviceSpec(info.name, { home: info.home, group: info.group, listen_ports: [...info.ports] }), monitor: { enabled: null, paths: [], externalDeps: [], history: { enabled: false, interval: "", rawRetention: "", aggregate: "", aggRetention: "" } }, plain: true, grants: [], artifactDigest: "9f".repeat(32), stale: false,
    expected: { installedDigest: "9f".repeat(32), execStart: info.systemd?.execStart ?? [], uid: 1001, gid: 1001 }, ...p,
  };
}

export function sample(p: Partial<Sample> = {}): Sample {
  return { cpuNs: 1_000_000_000, cpuRate: -1, memBytes: 64 << 20, memLimit: 512 << 20, pids: 7, ioRead: 1 << 20, ioWrite: 2 << 20, netRx: -1, netTx: -1, at: 1_766_000_000, ...p };
}

export function candidate(p: Partial<Candidate> = {}): Candidate {
  return { source: "unit", ref: unitRef("nginx.service"), process: null, summary: "active/running (enabled)", blocked: "", observed: "", service: "", docker: null, ...p };
}

/** 一个 nohup 起的 node 进程（会话 cgroup、年龄 1 天多、两个子进程、监听 3000） */
export function processInfo(p: Partial<ProcessInfo> = {}): ProcessInfo {
  return {
    pid: 4242, start: 91_338_201, user: "deploy", group: "deploy", uid: 1001, gid: 1001, exe: "/usr/bin/node", argv: ["node", "server.js", "--port", "3000"], cwd: "/aircreach/services/api-worker",
    ageSec: 93_784, tree: [4243, 4250], ports: [3000], stdout: "/var/log/api-worker.log", stderr: "/var/log/api-worker.log", envNames: ["API_URL", "AWS_SECRET_ACCESS_KEY", "NODE_ENV", "PORT"], cgroup: "/user.slice/user-1001.slice/session-12.scope", ...p,
  };
}

/** 进程候选：没有运行时引用（kind 为空） */
export function processCandidate(p: Partial<ProcessInfo> = {}, blocked = ""): Candidate {
  const process = processInfo(p);
  return { source: "process", ref: { kind: "", unit: "", container: "", containerId: "", project: "", workload: null }, process, summary: process.exe + " (" + process.user + ", pid " + process.pid + ")", blocked, observed: "", service: "", docker: null };
}

/** 工作负载候选（source workload）：observed 是让它保持收敛的 GitOps 工具，有它就只能登记 */
export function workloadCandidate(name: string, p: Partial<Workload> = {}, observed = ""): Candidate {
  const ref = workloadRef(name, p);
  return { source: "workload", ref, process: null, summary: ref.workload?.kind + " · " + ref.workload?.replicas + " replicas", blocked: "", observed, service: "", docker: null };
}

/** 工作负载的默认修订历史（新的在前，第一个是当前的） */
export const REVISIONS: readonly { revision: number; images: readonly string[]; created: string; current: boolean }[] = [
  { revision: 7, images: ["registry.example/web:1.4.2"], created: "2026-12-15T08:00:00Z", current: true },
  { revision: 6, images: ["registry.example/web:1.4.1"], created: "2026-12-12T10:30:00Z", current: false },
  { revision: 5, images: ["registry.example/web:1.4.0"], created: "2026-12-08T09:15:00Z", current: false },
];

/** kube 面板的内容：和后端的面板读同一个形状（panels.ts 按读 op 整理成这种） */
function kubePanel(id: string, k: KubeNative | null): PanelData | null {
  if (!k) return null;
  switch (id) {
    case "kube.pods":
      return { kind: "table", columns: ["name", "phase", "ready", "restarts", "waiting", "node", "ip", "started"].map((key) => ({ key })), rows: k.pods.map((p) => [p.name, p.phase, p.ready, p.restarts, p.waiting, p.node, p.ip, new Date(p.startedAt)]) };
    case "kube.related":
      return { kind: "table", columns: ["kind", "name", "detail"].map((key) => ({ key })), rows: [["Service", k.name, "ClusterIP 80/tcp"], ["Ingress", k.name, k.name + ".example.com"], ["ConfigMap", k.name + "-config", "2 keys"]] };
    case "kube.hpa":
      return { kind: "kv", items: [{ key: "name", value: k.hpa || "—" }, { key: "min", value: 2 }, { key: "max", value: 10 }, { key: "current", value: k.replicas }, { key: "desired", value: k.replicas }] };
    case "kube.history":
      return { kind: "table", columns: ["revision", "images", "created", "current"].map((key) => ({ key })), rows: REVISIONS.map((r) => ["#" + r.revision, r.images.join(", "), new Date(r.created), r.current]) };
    default:
      return null;
  }
}

const AFTER: Partial<Record<Action, Phase>> = { start: "running", stop: "stopped", restart: "running" };

/**
 * 服务替身：内存里的服务；动作按能力表改相位，写操作记在 calls 里。
 * 日志是 log 里的行，游标是行号；stats 每次 CPU 累加 0.2 秒；收养的预览摘要由请求推出，正式请求核对它。
 */
/** 替身的“摘要”：同样的正文同样的值（只用于比较机器上的文件与记录的版本是否相同） */
export function composeSha(text: string): string {
  let h = 0;
  for (const ch of text) h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return h.toString(16).padStart(8, "0").repeat(8);
}

/** 版本记录去掉正文（历史列表只列元数据） */
function withoutText<T extends { text: string }>({ text, ...rest }: T): Omit<T, "text"> {
  void text;
  return rest;
}

export function createTestServicesSource(init: { composeVersions?: ComposeVersionResult[]; machineFiles?: Record<string, string>; archives?: BackupArchive[]; imageUpdate?: boolean; services?: Service[]; details?: Record<string, Partial<ServiceDetail>>; log?: LogLine[]; samples?: Sample[]; candidates?: Candidate[]; runtimes?: CandidateRuntime[]; unitText?: string; panels?: Record<string, PanelData> } = {}) {
  let tick = 0;
  const digest = (r: AdoptRequest) => "p-" + r.name + "-" + (r.process ? r.process.pid : r.ref.unit || r.ref.container || r.ref.project || (r.ref.workload ? refName(r.ref) : "")) + (r.env.length ? "-" + r.env.join("+") : "");
  const find = (name: string) => {
    const s = self.data.find((x) => x.name === name);
    if (!s) throw new Error("no service " + name);
    return s;
  };
  const answer = (r: AdoptRequest, preview: string, opId: string): AdoptResult => {
    const proc = r.process ? (self.candidatesNow.find((c) => c.process?.pid === r.process?.pid)?.process ?? null) : null;
    const what = proc ? "process " + proc.pid : r.ref.kind === "kube" ? "workload " + refName(r.ref) : r.ref.project ? "compose project " + r.ref.project : r.ref.kind === "docker" ? "container " + r.ref.container : "unit " + r.ref.unit;
    return {
      message: opId ? what + " adopted by " + r.name : what + " would be adopted by " + r.name + "; adopt again with this preview to record it",
      preview, opId,
      spec: { home: proc ? r.home || "services" : "", group: proc ? r.group ?? "" : "", description: r.name, desired: { state: "running", enabled: r.ref.kind === "docker" || r.ref.kind === "kube" ? null : true, policy: "observe" }, dependsOn: [], unit: r.ref.unit, container: r.ref.container, containerId: r.ref.containerId, project: r.ref.project, restart: r.ref.kind === "docker" ? "unless-stopped" : "", workload: r.ref.workload },
      exec: proc ? { argv: [proc.exe, ...proc.argv.slice(1)], workingDir: proc.cwd.replace(/^.*\/services\/[^/]+\/?/, ""), user: proc.user, group: proc.group, envNames: [...r.env].sort() } : null,
      process: proc,
      steps: proc ? ["service.register", "unit.dropin.apply", "service.enable", "process.stop", "service.start"] : ["service.register"],
      notes: proc ? ["the service is down from the stop of process " + proc.pid + " and its " + proc.tree.length + " descendants (SIGTERM, SIGKILL after 10s) until airctl-" + r.name + ".service runs", "it wrote its output to " + proc.stdout + "; airctl-" + r.name + ".service writes it to the journal (service logs)", "if the handover fails, the daemon starts the process again as it was, in a transient unit"] : [],
    };
  };
  const latest = (path: string) => self.versions.filter((v) => v.path === path).sort((a, b) => b.version - a.version)[0];
  const record = (path: string, text: string, source: string, note: string): ComposeVersionResult => {
    const v = { version: Math.max(0, ...self.versions.map((x) => x.version)) + 1, path, sha256: composeSha(text), size: text.length, source, author: source === "import" ? "airctl" : "admin", note, created_at: 1_766_000_000 + self.versions.length * 600, text };
    self.versions = [...self.versions, v];
    return v;
  };
  const self = {
    data: [...(init.services ?? [service()])],
    log: [...(init.log ?? [])],
    candidatesNow: [...(init.candidates ?? [])],
    calls: [] as string[],
    logQueries: [] as string[],
    lastUpdate: null as ServiceUpdateParams | null,
    async list() {
      return self.data;
    },
    async show(name: string) {
      return serviceDetail(find(name), init.details?.[name]);
    },
    async logs(name: string, q: { tail?: number; since?: number; cursor?: string }): Promise<LogChunk> {
      self.logQueries.push(name + " " + (q.cursor ? "cursor=" + q.cursor : q.since ? "since" : "tail=" + (q.tail ?? 0)));
      const from = q.cursor ? Number(q.cursor) : q.since ? self.log.findIndex((l) => l.at >= (q.since ?? 0) * 1e6) : Math.max(0, self.log.length - (q.tail ?? 0));
      const lines = self.log.slice(from < 0 ? self.log.length : from);
      return { lines, cursor: String(self.log.length), cut: false };
    },
    async stats(name: string) {
      find(name);
      const base = init.samples?.[tick % (init.samples.length || 1)] ?? sample();
      tick += 1;
      return { ...base, cpuNs: base.cpuNs < 0 ? base.cpuNs : base.cpuNs + tick * 200_000_000 };
    },
    async act(name: string, action: Action) {
      self.calls.push(action + " " + name);
      const s = find(name);
      const phase = AFTER[action] ?? s.phase;
      if (s.kube) {
        const replicas = action === "stop" ? 0 : action === "start" ? Math.max(1, s.ref.workload?.replicas ?? 1) : s.kube.replicas;
        const kube = { ...s.kube, replicas, ready: replicas, updated: replicas, available: replicas };
        Object.assign(s, { phase: replicas ? "running" : "stopped", kube, capabilities: foldOrigin(s, kubeCapabilities(kube)) });
        return;
      }
      const fileState = action === "enable" ? "enabled" : action === "disable" ? "disabled" : s.systemd?.unitFileState;
      if (s.docker) {
        const status = s.docker.status === "paused" && !AFTER[action] ? "paused" : phase === "running" ? "running" : "exited";
        const restart = action === "enable" ? "unless-stopped" : action === "disable" ? "no" : s.docker.restart;
        Object.assign(s, { phase, capabilities: foldOrigin(s, containerCapabilities(status, restart)), docker: { ...s.docker, status, restart } });
        return;
      }
      Object.assign(s, { phase, capabilities: foldOrigin(s, capabilitiesFor(phase)), systemd: s.systemd ? { ...s.systemd, unitFileState: fileState } : null });
    },
    /** 扩展写：记在 calls 里；pause、unpause、kill 改容器状态（能力表跟着变），别的只记录 */
    async ext(name: string, op: string, params: Readonly<Record<string, string | boolean | number>>) {
      const s = find(name);
      self.calls.push(op.replace(/^service\.ext\.[a-z]+\./, "ext ") + " " + name + (Object.keys(params).length ? " " + JSON.stringify(params) : ""));
      if (s.kube && op.endsWith(".scale")) {
        const replicas = Number(params.replicas);
        const kube = { ...s.kube, replicas, ready: replicas, updated: replicas, available: replicas };
        Object.assign(s, { phase: replicas ? "running" : "stopped", kube, capabilities: foldOrigin(s, kubeCapabilities(kube)) });
      }
      const status = op.endsWith(".pause") ? "paused" : op.endsWith(".unpause") ? "running" : op.endsWith(".kill") ? "exited" : null;
      if (status && s.docker) {
        const phase: Phase = status === "paused" ? "paused" : status === "running" ? "running" : "stopped";
        Object.assign(s, { phase, capabilities: foldOrigin(s, containerCapabilities(status, s.docker.restart)), docker: { ...s.docker, status } });
      }
    },
    async panel(name: string, id: string): Promise<PanelData> {
      self.calls.push("panel " + id + " " + name);
      const k = find(name).kube;
      return init.panels?.[id] ?? kubePanel(id, k) ?? (id === "docker.top" ? { kind: "table", columns: ["PID", "USER", "COMMAND"], rows: [["4242", "grafana", "/run.sh"], ["4300", "grafana", "grafana server"]] } : { kind: "logs", text: "t=1 level=info msg=started\nt=2 level=warn msg=slow", cut: false });
    },
    async paramOptions(name: string, op: OpName, from: ParamFrom): Promise<readonly string[]> {
      self.calls.push("options " + op + " " + name);
      return op === "service.ext.kube.history" ? pickOptions({ revisions: REVISIONS }, from) : [];
    },
    async candidates() {
      return { candidates: self.candidatesNow, runtimes: init.runtimes ?? [{ kind: "systemd", listed: true, error: "" }, { kind: "docker", listed: true, error: "" }] };
    },
    async previewAdopt(r: AdoptRequest) {
      const observed = self.candidatesNow.find((c) => c.source === "workload" && refName(c.ref) === refName(r.ref))?.observed;
      if (r.source === "workload" && observed) throw new ControlError(422, "workload " + refName(r.ref) + " is managed by " + observed + ": register it (observed) instead of adopting it", "AIR-SAFETY-CHECK", "req-adopt-1", null);
      self.calls.push("preview " + (r.process ? "pid " + r.process.pid : refName(r.ref)) + " -> " + r.name + (r.home ? " @" + [r.home, r.group].filter(Boolean).join("/") : "") + (r.env.length ? " env " + r.env.join(",") : ""));
      return answer(r, digest(r), "");
    },
    async adopt(r: AdoptRequest, preview: string) {
      self.calls.push("adopt " + (r.process ? "pid " + r.process.pid : refName(r.ref)) + " -> " + r.name + " " + preview);
      if (preview !== digest(r)) throw new Error("changed since the preview");
      return answer(r, preview, "op-1");
    },
    async create(r: ServiceCreateParams) {
      const dk = r.runtime.docker;
      const what = dk ? "image " + dk.image + (dk.ports?.length ? " ports " + dk.ports.map((p) => (p.host_ip ? p.host_ip + ":" : "") + p.host + "->" + p.container).join(",") : "") + (dk.mounts?.length ? " mounts " + dk.mounts.map((m) => m.source + ":" + m.target).join(",") : "") : JSON.stringify(r.runtime.systemd?.exec?.argv ?? []) + (r.listen_ports.length ? " ports " + r.listen_ports.join(",") : "");
      self.calls.push("create " + r.name + " @" + [r.home || "services", r.group].filter(Boolean).join("/") + " " + what + (r.description ? " " + r.description : ""));
      if (self.data.some((s) => s.name === r.name)) throw new Error("service " + r.name + " already exists; use service update to change its contract");
      self.data = [...self.data, service({ name: r.name, home: r.home || "services", group: r.group ?? "", runtime: r.runtime.kind, installed: false, phase: "absent", reason: "", systemd: null, capabilities: null, ports: [...r.listen_ports], changedAt: Math.floor(Date.now() / 1000) })];
    },
    async update(p: ServiceUpdateParams) {
      const s = find(p.spec.name);
      self.calls.push("update " + p.spec.name + " rev " + p.revision + (p.monitor ? " monitor" : ""));
      if (p.revision !== 0 && p.revision !== s.revision) {
        throw new ControlError(409, "service " + p.spec.name + " is at revision " + s.revision + ", not " + p.revision, "AIR-CONFLICT", "req-update-1", null);
      }
      // 替身只推进 revision，并记住最近一次完整参数供断言
      self.lastUpdate = p;
      self.data = self.data.map((x) => (x.name === s.name ? { ...x, revision: x.revision + 1, changedAt: Math.floor(Date.now() / 1000) } : x));
    },
    async templates() {
      return TEMPLATES;
    },
    versions: [...(init.composeVersions ?? [])] as ComposeVersionResult[],
    async composeHistory(name: string) {
      find(name);
      return self.versions.map(withoutText).sort((a, b) => b.version - a.version);
    },
    async composeShow(name: string, version: number) {
      find(name);
      const v = self.versions.find((x) => x.version === version);
      if (!v) throw new ControlError(404, "service " + name + " has no compose version " + version, "AIR-NOT-FOUND", "req-compose-show", null);
      return v;
    },
    async composeFiles(name: string) {
      const c = find(name).compose;
      if (!c) throw new Error("not a compose project");
      return { project: c.project, working_dir: c.workingDir, files: c.configFiles.map((path) => ({ path, text: self.machineFiles[path] ?? "", sha256: composeSha(self.machineFiles[path] ?? "") })), missing: [] };
    },
    machineFiles: { ...(init.machineFiles ?? {}) } as Record<string, string>,
    async composeImport(name: string, note: string) {
      self.calls.push("compose.import " + name + (note ? " " + note : ""));
      const c = find(name).compose;
      const recorded = (c?.configFiles ?? []).flatMap((path) => {
        const text = self.machineFiles[path];
        const last = latest(path);
        if (text === undefined || last?.text === text) return [];
        return [record(path, text, "import", note)];
      });
      return { recorded: recorded.map(withoutText), unchanged: (c?.configFiles ?? []).filter((p) => !recorded.some((r) => r.path === p)), missing: [] };
    },
    async composeSet(p: ComposeSetParams) {
      self.calls.push("compose.set " + p.name + " " + p.path + " expect " + p.expect_version);
      const s = find(p.name);
      if (s.origin === "registered") throw new ControlError(409, "compose project " + s.name + " is external (registered) and read-only; adopt it to change its files", "AIR-CONFLICT", "req-compose-set", null);
      const last = latest(p.path);
      if ((last?.version ?? 0) !== p.expect_version) throw new ControlError(409, "compose file " + p.path + " changed: the latest version is " + (last?.version ?? 0) + ", not " + p.expect_version, "AIR-CONFLICT", "req-compose-set", null);
      if (last?.text === p.text) throw new ControlError(409, "compose file " + p.path + " already has this text", "AIR-CONFLICT", "req-compose-set", null);
      record(p.path, p.text, "set", p.note ?? "");
      self.machineFiles[p.path] = p.text;
    },
    archives: [...(init.archives ?? [])] as BackupArchive[],
    async backups(name: string) {
      find(name);
      return self.archives;
    },
    async backup(name: string, mounts: readonly string[]) {
      self.calls.push("backup " + name + (mounts.length ? " " + mounts.join(",") : ""));
      const s = find(name);
      const archive = name + "-20261215-221500.tar.gz";
      self.archives = [{ archive, size: 48_213_504, created_at: 1_766_000_000, container: s.docker?.name ?? name, image: s.docker?.image ?? "", mounts: mounts.length ? [...mounts] : (s.docker?.mounts ?? []).map((m) => m.destination) }, ...self.archives];
      return archive;
    },
    async restore(name: string, archive: string, mounts: readonly string[]) {
      self.calls.push("restore " + name + " " + archive + (mounts.length ? " " + mounts.join(",") : ""));
      const s = find(name);
      const a = self.archives.find((x) => x.archive === archive);
      if (!a) throw new ControlError(404, "archive " + archive + " not found", "AIR-NOT-FOUND", "req-restore", null);
      if (s.docker && a.image !== s.docker.image) throw new ControlError(409, "archive " + archive + " was taken from image " + a.image + ", the container runs " + s.docker.image + "; recreate it with the archive's image first", "AIR-CONFLICT", "req-restore", null);
    },
    imageUpdate: init.imageUpdate ?? false,
    async imageCheck(name: string) {
      self.calls.push("image.check " + name);
      const image = find(name).docker?.image ?? "";
      const local = "sha256:" + "1a".repeat(32);
      return { image, local: [image.split(":")[0] + "@" + local], remote: self.imageUpdate ? "sha256:" + "2b".repeat(32) : local, update: self.imageUpdate };
    },
    /** 终端替身：像容器里的 /bin/sh——回显输入，回车后执行（exit 结束会话，其余命令回一行“not found”）；输入与调整大小记在 calls */
    terminal(params: ExecParams, events: TerminalEvents): TerminalSession {
      self.calls.push("terminal " + params.name + " " + params.cmd.join(" ") + " " + params.rows + "x" + params.cols);
      const s = find(params.name);
      const enc = new TextEncoder();
      const out = (text: string) => setTimeout(() => !done && events.onOutput(enc.encode(text)), 0);
      let line = "";
      let done = false;
      const end = (e: TerminalEnd) => setTimeout(() => {
        if (done) return;
        done = true;
        events.onEnd(e);
      }, 0);
      if (s.capabilities?.ext.exec?.ok === false) end({ kind: "error", error: new ControlError(400, "container " + s.name + " is not running", "AIR-UNSUPPORTED", "req-exec", null) });
      else {
        setTimeout(() => events.onStart(s.docker?.id ?? "c0ffee"), 0);
        out("\x1b[1;32m/ #\x1b[0m ");
      }
      return {
        write(text) {
          self.calls.push("input " + JSON.stringify(text));
          for (const ch of text) {
            if (ch === "\r") {
              const cmd = line.trim();
              line = "";
              if (cmd === "exit") {
                out("\r\n");
                end({ kind: "result", result: { container: s.docker?.id ?? "", ended: "exited", exit: 0 } });
                return;
              }
              out("\r\n" + (cmd ? "sh: " + cmd + ": not found\r\n" : "") + "\x1b[1;32m/ #\x1b[0m ");
            } else if (ch === "\x7f") {
              if (line) out("\b \b");
              line = line.slice(0, -1);
            } else {
              line += ch;
              out(ch);
            }
          }
        },
        resize(rows, cols) {
          self.calls.push("resize " + rows + "x" + cols);
        },
        close() {
          self.calls.push("close");
          end({ kind: "closed", code: 1000, reason: null });
        },
      };
    },
    async unit(name: string) {
      return { unit: find(name).ref.unit, text: init.unitText ?? "[Service]\nUser=" + name + "\n" };
    },
  };
  return self satisfies ServicesSource;
}
