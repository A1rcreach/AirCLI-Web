import type { ServiceRoot } from "./roots";
import type { Text } from "../../contract/contract";
import type { Action, AdoptRequest, AdoptResult, ComposeNative, Candidate, CandidateRuntime, Capabilities, LogChunk, LogLine, Phase, ProcessInfo, Sample, RuntimeRef, DockerNative, Service, ServiceDetail, ServicesSource, Support, SystemdNative, TerminalEnd, TerminalEvents, TerminalSession } from "./source";
import { ControlError } from "../../control";
import { refName } from "./model";
import type { PanelData } from "./source";
import type { ParamFrom } from "./ext";
import type { OpName } from "../../control";
import type { BackupPolicyInfo, BackupSnapshotInfo, ComposePreviewParams, ComposeSetParams, ConfigDiffPlan, ConfigHistoryResult, ConfigVersionResult, ExecParams, ServiceCreateParams, ServiceSpec, ServiceUpdateParams, ServiceTemplate, UnitApplyParams, UnitPreviewParams } from "../../contract/contract";

/** 内置模板（与后端 control/domain/service/templates.go 同样的三份数据）：nginx 对外 8080，其余只绑 127.0.0.1；数据放服务目录下的 bind 挂载 */
const tplSpec = (name: string, description: string, image: string, listenPorts: number[], docker: { ports: { container: number; host: number; proto: string; host_ip?: string }[]; mounts: { type: string; source: string; target: string; read_only?: boolean }[]; command?: string[] }): ServiceTemplate => ({
  id: name,
  description,
  spec: { name: "", description: "", runtime: { kind: "docker", docker: { container: "", id: "", restart: "unless-stopped", image, ...docker } }, listen_ports: listenPorts, desired: { state: "running", policy: "report" }, depends_on: [] },
});
export const TEMPLATES: readonly ServiceTemplate[] = [
  tplSpec("nginx", "static web site: nginx serving the service's html directory on port 8080", "nginx:1.27", [], { ports: [{ container: 80, host: 8080, proto: "tcp" }], mounts: [{ type: "bind", source: "html", target: "/usr/share/nginx/html", read_only: true }] }),
  tplSpec("redis", "redis 7 for local clients (127.0.0.1:6379), append-only data in the service's data directory", "redis:7", [], { ports: [{ container: 6379, host: 6379, proto: "tcp", host_ip: "127.0.0.1" }], mounts: [{ type: "bind", source: "data", target: "/data" }], command: ["redis-server", "--appendonly", "yes"] }),
  tplSpec("registry", "private image registry (127.0.0.1:5000), images in the service's data directory", "registry:2", [], { ports: [{ container: 5000, host: 5000, proto: "tcp", host_ip: "127.0.0.1" }], mounts: [{ type: "bind", source: "data", target: "/var/lib/registry" }] }),
];

const empty: Text = { key: "" };
const yes: Support = { ok: true, reason: empty };
const no = (key: string, args?: Record<string, string>): Support => ({ ok: false, reason: args ? { key, args } : { key } });

/** 与后端能力描述符同一张表：动作 × 相位（开机启动与相位无关） */
export function capabilitiesFor(phase: Phase, opts: { canReload?: boolean; stats?: boolean } = {}): Capabilities {
  const when = (ok: boolean, key: string, args?: Record<string, string>) => (ok ? yes : no(key, args));
  return {
    ops: {
      start: when(phase === "stopped" || phase === "failed", "err.detail.service.not_while_phase", { phase }),
      stop: when(phase === "running" || phase === "starting" || phase === "degraded" || phase === "paused", "err.detail.service.not_while_phase", { phase }),
      restart: when(phase === "running" || phase === "degraded" || phase === "failed", "err.detail.service.not_while_phase", { phase }),
      reload: opts.canReload === false ? no("err.detail.systemd.no_reload") : when(phase === "running", "err.detail.service.not_while_phase", { phase }),
      enable: yes,
      disable: yes,
    },
    read: { logs: yes, "logs.follow": yes, stats: opts.stats === false ? no("err.detail.systemd.stats_service_only") : yes },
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

export const unitRef = (unit: string): RuntimeRef => ({ kind: "systemd", unit, container: "", containerId: "", project: "" });
export const containerRef = (container: string, containerId = container + "0123456789ab"): RuntimeRef => ({ kind: "docker", unit: "", container, containerId, project: "" });
export const composeRef = (project: string): RuntimeRef => ({ kind: "docker", unit: "", container: "", containerId: "", project });

/**
 * 容器能力表照后端 docker.Describe：启动、停止、重启看容器状态；没有 reload；
 * 开机启动是重启策略（enable 设 unless-stopped，disable 设 no，已经是那样时不可点）；扩展（pause、kill、top……）看容器状态。
 */
export const NO_RELOAD = "err.detail.docker.container_no_reload";
const FROM: Record<"start" | "stop" | "restart", readonly string[]> = { start: ["created", "exited"], stop: ["running", "restarting", "paused"], restart: ["running", "exited"] };
export function containerCapabilities(status: string, restart = "unless-stopped"): Capabilities {
  const by = (a: keyof typeof FROM) => (FROM[a].includes(status) ? yes : no("err.detail.docker.not_while_status", { status }));
  const notStatus = no("err.detail.docker.not_while_status", { status });
  const remove = status !== "removing" ? yes : notStatus;
  return {
    ops: {
      start: by("start"), stop: by("stop"), restart: by("restart"), reload: no(NO_RELOAD),
      enable: restart === "no" ? yes : no("err.detail.docker.restart_already", { policy: restart }),
      disable: restart === "no" ? no("err.detail.docker.restart_off") : yes,
    },
    read: { logs: yes, "logs.follow": yes, stats: status === "running" ? yes : no("err.detail.docker.container_not_running") },
    ext: {
      pause: status === "running" ? yes : notStatus,
      unpause: status === "paused" ? yes : notStatus,
      kill: ["running", "paused", "restarting"].includes(status) ? yes : notStatus,
      top: status === "running" ? yes : no("err.detail.docker.container_not_running"),
      "logs.export": yes,
      "logs.clear": yes,
      remove,
      purge: remove,
      recreate: status !== "removing" && status !== "dead" ? yes : notStatus,
      "network.connect": yes,
      "network.disconnect": yes,
      "image.check": yes,
      exec: status === "running" ? yes : no("err.detail.docker.container_not_running"),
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
export const ACT_ON_ONE = "err.detail.docker.not_one_object";
export function composeCapabilities(c: ComposeNative, podman = false): Capabilities {
  const running = c.members.filter((m) => m.status === "running").length;
  const files = podman ? no("err.detail.docker.podman_compose_readonly") : yes;
  return {
    ops: {
      start: running < c.members.length ? yes : no("err.detail.docker.project_all_running"),
      stop: running > 0 ? yes : no("err.detail.docker.project_none_running"),
      restart: c.members.length ? yes : no("err.detail.docker.project_missing", { project: c.project }),
      reload: no(NO_RELOAD),
      enable: no("err.detail.docker.compose_no_policy"),
      disable: no("err.detail.docker.compose_no_policy"),
    },
    read: { logs: yes, "logs.follow": yes, stats: running ? yes : no("err.detail.docker.project_none_running") },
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

/**
 * 记录本身排除的生命周期操作（后端 lifecycleRefusal）
 */
export function lifecycleRefusal(s: Pick<Service, "name" | "origin" | "installed">): Text {
  if (s.origin === "registered") return { key: "err.detail.service.registered", args: { name: s.name } };
  if (s.origin === "managed" && !s.installed) return { key: "err.detail.service.is_not_installed", args: { service: s.name } };
  return empty;
}

/** docker 扩展里的读（其余都是写）和换掉对象的写（后端 api.Extensions） */
const EXT_READS = ["top", "logs.export", "pods", "related", "hpa", "history", "image.check", "compose.show", "compose.files"];
const EXT_REPLACES = ["remove", "purge", "recreate"];

/** 把记录的来源折进运行时的能力表，和后端 capabilities() 一样：生命周期与扩展写按来源排除，读保留；受管容器的换掉对象的扩展用 install/uninstall */
export function foldOrigin(s: Pick<Service, "name" | "origin" | "installed" | "runtime">, caps: Capabilities): Capabilities {
  const why = lifecycleRefusal(s);
  const managed = no("err.detail.service.managed_replaces", { name: s.name });
  const ext = Object.fromEntries(
    Object.entries(caps.ext).map(([name, sup]) => {
      const read = EXT_READS.includes(name);
      if (why.key && (!read || (s.origin === "managed" && !s.installed))) return [name, { ok: false, reason: why }];
      if (s.origin === "managed" && s.runtime === "docker" && EXT_REPLACES.includes(name)) return [name, managed];
      return [name, sup];
    }),
  );
  return { ops: why.key ? Object.fromEntries(Object.keys(caps.ops).map((op) => [op, { ok: false, reason: why }])) : caps.ops, read: caps.read, ext, panels: caps.panels };
}

export function service(p: Partial<Service> = {}): Service {
  const phase = p.phase ?? "running";
  const name = p.name ?? "web";
  const s: Service = {
    name, home: "services", group: "", auto: false, pinned: false, origin: "managed", runtime: "systemd", ref: unitRef("airctl-" + name + ".service"), installed: true, revision: 3, changedAt: 1_766_000_000, runAs: name, privileged: false,
    phase, reason: empty, systemd: systemdNative(), docker: null, compose: null, capabilities: capabilitiesFor(phase), desired: { state: "running", enabled: true, policy: "auto" },
    ports: [8080], listeningPorts: [], dependsOn: [], target: "", note: "", ...p,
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
    info, description: info.name + " service", spec: serviceSpec(info.name, { home: info.home, group: info.group, listen_ports: [...info.ports] }), monitor: { enabled: null, paths: [], externalDeps: [], collect: { enabled: false, intervalSeconds: 0, metrics: [], retentionDays: 0 }, alerts: [] }, plain: true, grants: [], artifactDigest: "9f".repeat(32), stale: false,
    expected: { installedDigest: "9f".repeat(32), execStart: info.systemd?.execStart ?? [], uid: 1001, gid: 1001 }, ...p,
  };
}

export function sample(p: Partial<Sample> = {}): Sample {
  return { cpuNs: 1_000_000_000, cpuRate: -1, memBytes: 64 << 20, memLimit: 512 << 20, pids: 7, ioRead: 1 << 20, ioWrite: 2 << 20, netRx: -1, netTx: -1, at: 1_766_000_000, ...p };
}

const noText: Text = { key: "" };

export function candidate(p: Partial<Candidate> = {}): Candidate {
  return { source: "unit", ref: unitRef("nginx.service"), process: null, summary: { key: "result.candidate.summary.unit", args: { active: "active", sub: "running", file: "enabled" } }, blocked: noText, observed: noText, service: "", docker: null, ...p };
}

/** 一个 nohup 起的 node 进程（会话 cgroup、年龄 1 天多、两个子进程、监听 3000） */
export function processInfo(p: Partial<ProcessInfo> = {}): ProcessInfo {
  return {
    pid: 4242, start: 91_338_201, user: "deploy", group: "deploy", uid: 1001, gid: 1001, exe: "/usr/bin/node", argv: ["node", "server.js", "--port", "3000"], cwd: "/aircreach/services/api-worker",
    ageSec: 93_784, tree: [4243, 4250], ports: [3000], stdout: "/var/log/api-worker.log", stderr: "/var/log/api-worker.log", envNames: ["API_URL", "AWS_SECRET_ACCESS_KEY", "NODE_ENV", "PORT"], cgroup: "/user.slice/user-1001.slice/session-12.scope", ...p,
  };
}

/** 进程候选：没有运行时引用（kind 为空） */
export function processCandidate(p: Partial<ProcessInfo> = {}, blocked: Text = noText): Candidate {
  const process = processInfo(p);
  return { source: "process", ref: { kind: "", unit: "", container: "", containerId: "", project: "" }, process, summary: { key: "result.candidate.summary.process", args: { exe: process.exe, user: process.user, pid: String(process.pid) } }, blocked, observed: noText, service: "", docker: null };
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

export const serviceRoot = (p: Partial<ServiceRoot> = {}): ServiceRoot => {
  const name = p.name ?? "services";
  return { name, path: "/aircreach/" + name, pattern: "{service}", mode: "managed", monitorDefault: true, ignore: [".*", "README*", "readme*", "*.md", "LICENSE*", "NOTICE*"], default: name === "services", builtin: name === "services", ...p };
};

export function createTestServicesSource(init: { composeVersions?: ConfigVersionResult[]; unitVersions?: ConfigVersionResult[]; machineFiles?: Record<string, string>; snapshots?: BackupSnapshotInfo[]; backupPolicies?: BackupPolicyInfo[]; imageUpdate?: boolean; services?: Service[]; details?: Record<string, Partial<ServiceDetail>>; log?: LogLine[]; samples?: Sample[]; roots?: readonly ServiceRoot[]; candidates?: Candidate[]; runtimes?: CandidateRuntime[]; unitText?: string; panels?: Record<string, PanelData> } = {}) {
  let tick = 0;
  const digest = (r: AdoptRequest) => "p-" + r.name + "-" + (r.process ? r.process.pid : r.ref.unit || r.ref.container || r.ref.project) + (r.env.length ? "-" + r.env.join("+") : "");
  const find = (name: string) => {
    const s = self.data.find((x) => x.name === name);
    if (!s) throw new Error("no service " + name);
    return s;
  };
  const answer = (r: AdoptRequest, preview: string, opId: string): AdoptResult => {
    const proc = r.process ? (self.candidatesNow.find((c) => c.process?.pid === r.process?.pid)?.process ?? null) : null;
    const what = proc ? "process " + proc.pid : r.ref.project ? "compose project " + r.ref.project : r.ref.kind === "docker" ? "container " + r.ref.container : "unit " + r.ref.unit;
    const unit = "airctl-" + r.name + ".service";
    return {
      text: opId
        ? proc
          ? { key: "result.adopt.process", args: { pid: String(proc.pid), name: r.name, unit } }
          : r.ref.project
            ? { key: "result.adopt.compose", args: { object: r.ref.project, name: r.name, phase: "running" } }
            : r.ref.kind === "docker"
              ? { key: "result.adopt.container", args: { object: r.ref.container, name: r.name, phase: "running" } }
              : { key: "result.adopt.unit", args: { unit: r.ref.unit, name: r.name } }
        : { key: "result.adopt.preview", args: { what, name: r.name } },
      preview, opId,
      spec: { home: proc ? r.home || "services" : "", group: proc ? r.group ?? "" : "", description: r.name, desired: { state: "running", enabled: r.ref.kind === "docker" ? null : true, policy: "observe" }, dependsOn: [], unit: r.ref.unit, container: r.ref.container, containerId: r.ref.containerId, project: r.ref.project, restart: r.ref.kind === "docker" ? "unless-stopped" : "" },
      exec: proc ? { argv: [proc.exe, ...proc.argv.slice(1)], workingDir: proc.cwd.replace(/^.*\/services\/[^/]+\/?/, ""), user: proc.user, group: proc.group, envNames: [...r.env].sort() } : null,
      process: proc,
      steps: proc ? ["service.register", "unit.dropin.apply", "service.enable", "process.stop", "service.start"] : ["service.register"],
      notes: proc ? [
        { key: "result.adopt.note.downtime", args: { pid: String(proc.pid), descendants: String(proc.tree.length), unit } },
        { key: "result.adopt.note.output", args: { file: proc.stdout, unit } },
        { key: "result.adopt.note.rollback" },
      ] : [],
    };
  };
  const latest = (path: string) => self.versions.filter((v) => v.path === path).sort((a, b) => b.revision - a.revision)[0];
  const record = (name: string, path: string, text: string, source: string, note: string): ConfigVersionResult => {
    const v: ConfigVersionResult = { domain: "compose", target: name, revision: Math.max(0, ...self.versions.map((x) => x.revision)) + 1, path, sha256: composeSha(text), size: text.length, source, author: source === "import" ? "airctl" : "admin", note, created_at: 1_766_000_000 + self.versions.length * 600, text };
    self.versions = [...self.versions, v];
    return v;
  };
  const makeDiffPlan = (domain: string, target: string, path: string | undefined, expectedRev: number, expectedSha: string, beforeText: string, afterText: string): ConfigDiffPlan => {
    const proposedSha = composeSha(afterText);
    const changed = beforeText !== afterText;
    const beforeLines = beforeText ? beforeText.split("\n") : [];
    const afterLines = afterText ? afterText.split("\n") : [];
    const lines = changed
      ? [...beforeLines.map((text) => ({ kind: "del", text })), ...afterLines.map((text) => ({ kind: "add", text }))]
      : [];
    return {
      domain,
      target,
      ...(path ? { path } : {}),
      expected_revision: expectedRev,
      expected_sha256: expectedSha,
      proposed_sha256: proposedSha,
      changed,
      added: changed ? afterLines.length : 0,
      removed: changed ? beforeLines.length : 0,
      unified_diff: changed ? `--- v${expectedRev}\n+++ proposed\n` + lines.map((l) => (l.kind === "add" ? "+" : "-") + l.text).join("\n") : "",
      hunks: changed ? [{ old_start: 1, old_count: beforeLines.length, new_start: 1, new_count: afterLines.length, lines }] : [],
      risk_level: changed ? "medium" : "low",
      issues: [],
      stateless: true,
    };
  };
  let roots: readonly ServiceRoot[] = init.roots ?? [serviceRoot()];
  const self = {
    data: [...(init.services ?? [service()])],
    log: [...(init.log ?? [])],
    candidatesNow: [...(init.candidates ?? [])],
    calls: [] as string[],
    saved: [] as (readonly ServiceRoot[])[],
    logQueries: [] as string[],
    lastUpdate: null as ServiceUpdateParams | null,
    async roots() {
      return roots;
    },
    async setRoots(next: readonly ServiceRoot[]) {
      self.calls.push("setRoots");
      self.saved.push(next);
      roots = next;
      return roots;
    },
    async list() {
      return self.data;
    },
    async show(name: string) {
      return serviceDetail(find(name), init.details?.[name]);
    },
    async logs(name: string, q: { tail?: number; since?: number; cursor?: string }): Promise<LogChunk> {
      self.logQueries.push(name + " " + (q.cursor ? "cursor=" + q.cursor : q.since ? "since" : "tail=" + (q.tail ?? 0)));
      const from = q.cursor ? Number(q.cursor) : q.since ? self.log.findIndex((l) => l.at >= (q.since ?? 0)) : Math.max(0, self.log.length - (q.tail ?? 0));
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
      const status = op.endsWith(".pause") ? "paused" : op.endsWith(".unpause") ? "running" : op.endsWith(".kill") ? "exited" : null;
      if (status && s.docker) {
        const phase: Phase = status === "paused" ? "paused" : status === "running" ? "running" : "stopped";
        Object.assign(s, { phase, capabilities: foldOrigin(s, containerCapabilities(status, s.docker.restart)), docker: { ...s.docker, status } });
      }
    },
    async panel(name: string, id: string): Promise<PanelData> {
      self.calls.push("panel " + id + " " + name);
      return init.panels?.[id] ?? (id === "docker.top" ? { kind: "table", columns: ["PID", "USER", "COMMAND"], rows: [["4242", "grafana", "/run.sh"], ["4300", "grafana", "grafana server"]] } : { kind: "logs", text: "t=1 level=info msg=started\nt=2 level=warn msg=slow", cut: false });
    },
    async paramOptions(name: string, op: OpName, from: ParamFrom): Promise<readonly string[]> {
      self.calls.push("options " + op + " " + name);
      void from;
      return [];
    },
    async candidates() {
      return { candidates: self.candidatesNow, runtimes: init.runtimes ?? [{ kind: "systemd", listed: true, error: empty }, { kind: "docker", listed: true, error: empty }] };
    },
    async previewAdopt(r: AdoptRequest) {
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
      self.data = [...self.data, service({ name: r.name, home: r.home || "services", group: r.group ?? "", runtime: r.runtime.kind, installed: false, phase: "absent", reason: empty, systemd: null, capabilities: null, ports: [...r.listen_ports], changedAt: Math.floor(Date.now() / 1000) })];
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
    versions: [...(init.composeVersions ?? [])] as ConfigVersionResult[],
    unitVersions: [...(init.unitVersions ?? [])] as ConfigVersionResult[],
    async composeHistory(name: string, params?: { path?: string; before_revision?: number; limit?: number }): Promise<ConfigHistoryResult> {
      find(name);
      let sorted = [...self.versions].sort((a, b) => b.revision - a.revision);
      if (params?.path) sorted = sorted.filter((v) => v.path === params.path);
      const total = sorted.length;
      const before = params?.before_revision;
      const filtered = before !== undefined ? sorted.filter((v) => v.revision < before) : sorted;
      const limit = params?.limit ?? 20;
      const page = filtered.slice(0, limit).map(withoutText);
      const hasMore = filtered.length > limit;
      return { domain: "compose", target: name, versions: page, total, has_more: hasMore, next_before: hasMore ? page[page.length - 1]?.revision : undefined };
    },
    async composeShow(name: string, revision?: number) {
      find(name);
      const sorted = [...self.versions].sort((a, b) => b.revision - a.revision);
      const v = revision !== undefined ? sorted.find((x) => x.revision === revision) : sorted[0];
      if (!v) throw new ControlError(404, "service " + name + " has no compose revision " + String(revision ?? "latest"), "AIR-NOT-FOUND", "req-compose-show", null);
      return v;
    },
    async composePreview(p: ComposePreviewParams): Promise<ConfigDiffPlan> {
      find(p.name);
      const last = latest(p.path);
      const expectedRev = last?.revision ?? 0;
      const expectedSha = last?.sha256 ?? "";
      const beforeText = last?.text ?? self.machineFiles[p.path] ?? "";
      return makeDiffPlan("compose", p.name, p.path, expectedRev, expectedSha, beforeText, p.text);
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
        return [record(name, path, text, "import", note)];
      });
      return { recorded: recorded.map(withoutText), unchanged: (c?.configFiles ?? []).filter((p) => !recorded.some((r) => r.path === p)), missing: [] };
    },
    async composeSet(p: ComposeSetParams) {
      self.calls.push("compose.set " + p.name + " " + p.path + " expect " + p.expect_revision);
      const s = find(p.name);
      if (s.origin === "registered") throw new ControlError(409, "compose project " + s.name + " is external (registered) and read-only; adopt it to change its files", "AIR-CONFLICT", "req-compose-set", null);
      const last = latest(p.path);
      if ((last?.revision ?? 0) !== p.expect_revision) throw new ControlError(409, "compose file " + p.path + " changed: the latest revision is " + (last?.revision ?? 0) + ", not " + p.expect_revision, "AIR-CONFLICT", "req-compose-set", null);
      if (p.expect_sha256 && last && last.sha256 !== p.expect_sha256) throw new ControlError(409, "compose file sha256 mismatch", "AIR-CONFLICT", "req-compose-set", null);
      if (last?.text === p.text) throw new ControlError(409, "compose file " + p.path + " already has this text", "AIR-CONFLICT", "req-compose-set", null);
      record(p.name, p.path, p.text, "set", p.note ?? "");
      self.machineFiles[p.path] = p.text;
    },
    snapshots: [...(init.snapshots ?? [])] as BackupSnapshotInfo[],
    backupPoliciesList: [...(init.backupPolicies ?? [{
      id: "pol-default",
      name: "default-service-policy",
      source_kind: "service_docker",
      source_spec: { service_name: "grafana" },
      target_id: "tgt-1",
      schedule_expr: "0 3 * * *",
      timezone: "UTC",
      misfire_policy: "skip",
      retention: { keep_last: 7, hourly: 0, daily: 7, weekly: 4, monthly: 6, yearly: 0, max_age_days: 0, min_keep: 1 },
      restore_drill_days: 30,
      failure_alert_threshold: 2,
      enabled: true,
      consecutive_failures: 0,
      chain_head_sha256: "",
      created_by: "admin",
      created_at: 1_766_000_000,
      updated_at: 1_766_000_000,
    }])] as BackupPolicyInfo[],
    async backupPolicies(name: string) {
      find(name);
      return self.backupPoliciesList;
    },
    async backups(name: string) {
      find(name);
      return self.snapshots;
    },
    async backup(name: string, policyId: string, mounts: readonly string[]) {
      self.calls.push("backup " + name + " " + policyId + (mounts.length ? " " + mounts.join(",") : ""));
      find(name);
      const id = "snap-" + (self.snapshots.length + 1);
      self.snapshots = [{
        id,
        policy_id: policyId,
        target_id: "tgt-1",
        run_id: "run-1",
        object_key: "acbk/" + id + ".acbk",
        manifest_key: "acbk/" + id + ".manifest.json",
        manifest_sha256: "a".repeat(64),
        prev_manifest_sha256: "",
        ciphertext_sha256: "b".repeat(64),
        ciphertext_bytes: 48_213_504,
        envelope_kind: "recovery_x25519",
        verify_state: "unverified",
        pinned: false,
        created_at: 1_766_000_000,
      }, ...self.snapshots];
      return id;
    },
    async restore(name: string, snapshotId: string, mounts: readonly string[]) {
      self.calls.push("restore " + name + " " + snapshotId + (mounts.length ? " " + mounts.join(",") : ""));
      find(name);
      const snap = self.snapshots.find((x) => x.id === snapshotId);
      if (!snap) throw new ControlError(404, "snapshot " + snapshotId + " not found", "AIR-NOT-FOUND", "req-restore", null);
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
    async unitHistory(name: string, params?: { before_revision?: number; limit?: number }): Promise<ConfigHistoryResult> {
      find(name);
      const sorted = [...self.unitVersions].sort((a, b) => b.revision - a.revision);
      const before = params?.before_revision;
      const filtered = before !== undefined ? sorted.filter((v) => v.revision < before) : sorted;
      const limit = params?.limit ?? 20;
      const page = filtered.slice(0, limit).map(withoutText);
      const hasMore = filtered.length > limit;
      return { domain: "systemd_unit", target: name, versions: page, total: sorted.length, has_more: hasMore, next_before: hasMore ? page[page.length - 1]?.revision : undefined };
    },
    async unitShow(name: string, revision?: number) {
      find(name);
      const sorted = [...self.unitVersions].sort((a, b) => b.revision - a.revision);
      const v = revision !== undefined ? sorted.find((x) => x.revision === revision) : sorted[0];
      if (!v) throw new ControlError(404, "service " + name + " has no unit revision", "AIR-NOT-FOUND", "req-unit-show", null);
      return v;
    },
    async unitPreview(p: UnitPreviewParams): Promise<ConfigDiffPlan> {
      const s = find(p.name);
      const latestUnit = [...self.unitVersions].sort((a, b) => b.revision - a.revision)[0];
      const expectedRev = latestUnit?.revision ?? 0;
      const expectedSha = latestUnit?.sha256 ?? "";
      const beforeText = latestUnit?.text ?? init.unitText ?? "[Service]\nUser=" + p.name + "\n";
      if (p.rollback_revision !== undefined) {
        const target = self.unitVersions.find((v) => v.revision === p.rollback_revision);
        if (!target) throw new ControlError(404, "unit revision not found", "AIR-NOT-FOUND", "req-unit-preview", null);
        return makeDiffPlan("systemd_unit", p.name, s.ref.unit, expectedRev, expectedSha, beforeText, target.text);
      }
      const afterText = "[Service]\nUser=" + p.name + "\nRestart=on-failure\nRestartSec=5\n";
      return makeDiffPlan("systemd_unit", p.name, s.ref.unit, expectedRev, expectedSha, beforeText, afterText);
    },
    async unitApply(p: UnitApplyParams) {
      self.calls.push("unit.apply " + p.name + " expect " + p.expect_revision);
      const s = find(p.name);
      const latestUnit = [...self.unitVersions].sort((a, b) => b.revision - a.revision)[0];
      const currentRev = latestUnit?.revision ?? 0;
      if (p.expect_revision !== currentRev) throw new ControlError(409, "unit revision conflict", "AIR-CONFLICT", "req-unit-apply", null);
      const text = "[Service]\nUser=" + p.name + "\nRestart=on-failure\nRestartSec=5\n";
      const rev = currentRev + 1;
      self.unitVersions = [
        ...self.unitVersions,
        { domain: "systemd_unit", target: p.name, revision: rev, path: s.ref.unit, sha256: composeSha(text), size: text.length, source: "apply", author: "admin", note: p.note ?? "", created_at: 1_766_000_000 + rev * 600, text },
      ];
    },
  };
  return self satisfies ServicesSource;
}

export function sampleServiceFleet(): [Service, Service, Service, Service] {
  return [
    service({ name: "web" }),
    service({ name: "worker", phase: "failed", reason: { key: "err.detail.docker.dead" }, systemd: systemdNative({ activeState: "failed", subState: "failed", mainPid: 0, restarts: 3 }) }),
    service({ name: "backup", phase: "stopped", desired: { state: "stopped", enabled: false, policy: "auto" }, systemd: systemdNative({ unitFileState: "disabled", activeState: "inactive", subState: "dead" }) }),
    service({ name: "grafana", phase: "absent", installed: false, systemd: null, capabilities: null, reason: { key: "" } }),
  ];
}
