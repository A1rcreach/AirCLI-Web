import type { Action, AdoptRequest, AdoptResult, Candidate, Capabilities, LogChunk, LogLine, Phase, Sample, RuntimeRef, RuntimeStatus, DockerNative, Service, ServiceDetail, ServicesSource, Support, SystemdNative } from "./source";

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
  };
}

export function systemdNative(p: Partial<SystemdNative> = {}): SystemdNative {
  return {
    loadState: "loaded", loadError: "", activeState: "active", subState: "running", unitFileState: "enabled", fragmentPath: "/etc/systemd/system/web.service",
    dropIns: [], execStart: ["/usr/local/bin/web --listen 127.0.0.1:8080"], user: "web", group: "web", workingDir: "/srv/web",
    mainPid: 4242, restarts: 0, exitStatus: 0, canReload: true, ...p,
  };
}

export const unitRef = (unit: string): RuntimeRef => ({ kind: "systemd", unit, container: "", containerId: "" });
export const containerRef = (container: string, containerId = container + "0123456789ab"): RuntimeRef => ({ kind: "docker", unit: "", container, containerId });

/** 与后端 docker 后端的能力描述一致：容器只观测，动作一律不支持；停着的容器没有资源采样 */
export const OBSERVED = "airctl observes containers only; it does not start or stop them yet";
export function containerCapabilities(status: string): Capabilities {
  const no = { ok: false, reason: OBSERVED };
  return {
    ops: { start: no, stop: no, restart: no, reload: no, enable: no, disable: no },
    read: { logs: yes, "logs.follow": yes, stats: status === "running" ? yes : { ok: false, reason: "the container is not running" } },
  };
}

export function dockerNative(p: Partial<DockerNative> = {}): DockerNative {
  return {
    id: "3f2a9c1d0b7e", name: "grafana", status: "running", health: "healthy", exitCode: 0, oomKilled: false, restartCount: 0, restart: "unless-stopped", image: "grafana/grafana:11.3.0", imageId: "sha256:" + "ab".repeat(32), startedAt: "2026-12-15T08:00:00Z",
    ports: [{ containerPort: 3000, proto: "tcp", hostIp: "127.0.0.1", hostPort: 3001 }], mounts: [{ type: "volume", source: "grafana-data", destination: "/var/lib/grafana", rw: true }], networks: ["bridge"], labels: {}, ...p,
  };
}

/** 登记的容器服务（origin registered，运行时 docker） */
export function containerService(p: Partial<Service> & { status?: string } = {}): Service {
  const { status = "running", ...rest } = p;
  const name = rest.name ?? "grafana";
  return service({ name, kind: "app", origin: "registered", runtime: "docker", ref: containerRef(name), systemd: null, docker: dockerNative({ name, status }), capabilities: containerCapabilities(status), phase: status === "running" ? "running" : "stopped", ...rest });
}

export function runtimeStatus(state: string, p: Partial<RuntimeStatus> = {}): RuntimeStatus {
  return { state, version: "", endpoint: "", reason: "", ...p };
}

export function service(p: Partial<Service> = {}): Service {
  const phase = p.phase ?? "running";
  const name = p.name ?? "web";
  return {
    name, kind: "app", origin: "managed", runtime: "systemd", ref: unitRef("airctl-" + name + ".service"), installed: true, revision: 3, runAs: name, privileged: false,
    phase, reason: "", systemd: systemdNative(), docker: null, capabilities: capabilitiesFor(phase), desired: { state: "running", enabled: true, policy: "auto" },
    ports: [8080], dependsOn: [], target: "", note: "", ...p,
  };
}

export function serviceDetail(info: Service, p: Partial<ServiceDetail> = {}): ServiceDetail {
  return {
    info, description: info.name + " service", monitor: { paths: [], ports: [...info.ports], externalDeps: [] }, plain: true, approvals: [], artifactDigest: "9f".repeat(32), stale: false,
    expected: { installedDigest: "9f".repeat(32), execStart: info.systemd?.execStart ?? [], uid: 1001, gid: 1001 }, ...p,
  };
}

export function sample(p: Partial<Sample> = {}): Sample {
  return { cpuNs: 1_000_000_000, memBytes: 64 << 20, memLimit: 512 << 20, pids: 7, ioRead: 1 << 20, ioWrite: 2 << 20, netRx: -1, netTx: -1, at: 1_766_000_000, ...p };
}

export function candidate(p: Partial<Candidate> = {}): Candidate {
  return { source: "unit", ref: unitRef("nginx.service"), summary: "active/running (enabled)", blocked: "", ...p };
}

const AFTER: Partial<Record<Action, Phase>> = { start: "running", stop: "stopped", restart: "running" };

/**
 * 服务替身：内存里的服务；动作按能力表改相位，写操作记在 calls 里。
 * 日志是 log 里的行，游标是行号；stats 每次 CPU 累加 0.2 秒；收养的预览摘要由请求推出，正式请求核对它。
 */
export function createTestServicesSource(init: { services?: Service[]; details?: Record<string, Partial<ServiceDetail>>; log?: LogLine[]; samples?: Sample[]; candidates?: Candidate[]; unitText?: string; runtimes?: Record<string, RuntimeStatus> } = {}) {
  let tick = 0;
  const digest = (r: AdoptRequest) => "p-" + r.name + "-" + r.ref.unit;
  const find = (name: string) => {
    const s = self.data.find((x) => x.name === name);
    if (!s) throw new Error("no service " + name);
    return s;
  };
  const answer = (r: AdoptRequest, preview: string, opId: string): AdoptResult => ({
    message: opId ? "unit " + r.ref.unit + " adopted by " + r.name : "unit " + r.ref.unit + " would be adopted by " + r.name + "; adopt again with this preview to record it",
    preview, opId, spec: { description: r.name, desired: { state: "running", enabled: true, policy: "observe" }, dependsOn: [], unit: r.ref.unit },
  });
  const self = {
    data: [...(init.services ?? [service()])],
    log: [...(init.log ?? [])],
    candidatesNow: [...(init.candidates ?? [])],
    calls: [] as string[],
    logQueries: [] as string[],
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
      return { ...base, cpuNs: base.cpuNs + tick * 200_000_000 };
    },
    async act(name: string, action: Action) {
      self.calls.push(action + " " + name);
      const s = find(name);
      const phase = AFTER[action] ?? s.phase;
      const fileState = action === "enable" ? "enabled" : action === "disable" ? "disabled" : s.systemd?.unitFileState;
      Object.assign(s, { phase, capabilities: capabilitiesFor(phase), systemd: s.systemd ? { ...s.systemd, unitFileState: fileState } : null });
    },
    async candidates() {
      return self.candidatesNow;
    },
    async previewAdopt(r: AdoptRequest) {
      self.calls.push("preview " + r.ref.unit + " -> " + r.name);
      return answer(r, digest(r), "");
    },
    async adopt(r: AdoptRequest, preview: string) {
      self.calls.push("adopt " + r.ref.unit + " -> " + r.name + " " + preview);
      if (preview !== digest(r)) throw new Error("changed since the preview");
      return answer(r, preview, "op-1");
    },
    runtimesNow: { ...(init.runtimes ?? { systemd: runtimeStatus("ready", { endpoint: "system bus" }) }) } as Record<string, RuntimeStatus>,
    async runtimes() {
      return self.runtimesNow;
    },
    async startRuntime(kind: string) {
      self.calls.push("runtime.start " + kind);
      self.runtimesNow = { ...self.runtimesNow, [kind]: runtimeStatus("ready") };
    },
    async unit(name: string) {
      return { unit: find(name).ref.unit, text: init.unitText ?? "[Service]\nUser=" + name + "\n" };
    },
  };
  return self satisfies ServicesSource;
}
