import { describe, expect, it } from "vitest";
import { createControlTransport, type SessionChannel } from "../control";
import { createControlSettingSource, SettingRejected } from "../settings";
import { createControlNotificationSource } from "../modules/notifications/source";
import { createControlFactSource } from "../access";
import { createControlSystemSource } from "../modules/system/source";
import { createControlTemplateSource } from "../modules/identity/template";
import { createControlRuntimesSource } from "../modules/runtimes/source";
import { createControlServicesSource, systemdSpec, toWireMonitor } from "../modules/services/source";
import { createControlDiscoverySource, managedScope } from "../modules/discovery/source";
import { createControlServiceAlertsSource } from "../modules/service-alerts/source";

type Handler = (op: string, body: Record<string, unknown>) => { status?: number; result?: unknown; error?: { code?: string; text?: { key: string; args?: Record<string, string> }; request_id?: string } };

/** 这些用例不开会话 */
const NO_CHANNEL: SessionChannel = { open: () => { throw new Error("no session in this test"); } };

function transportWith(handler: Handler, confirm: Record<string, "none" | "standard" | "critical"> = {}) {
  const calls: { op: string; body: Record<string, unknown>; confirm: string | undefined }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const op = url.split("/").pop() ?? "";
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    calls.push({ op, body, confirm: (init.headers as Record<string, string>)["X-AirCreach-Confirm"] });
    const r = handler(op, body);
    return new Response(JSON.stringify(r.error ? { error: r.error } : { result: r.result }), { status: r.status ?? 200 });
  }) as unknown as typeof fetch;
  return { transport: createControlTransport({ fetchImpl, confirmTier: (op) => confirm[op] ?? "none" }), calls };
}

const show = { account: "zhu", catalog_digest: "d1", revision: 3, values: { "ui.theme": "glass", "not.a.key": 1 }, locks: { "ui.confirm_hold_ms": { floor: 1500, updated_by: "admin", updated_at: 1_765_000_000 } }, system_effective: { "plugin.allow_forms": false } };

describe("预置模板提示的控制服务实现", () => {
  const wire = { digest: "d9", version: 3, current_version: 4, added: ["notify.list"], dropped: null, state: "pending" };
  it("只有 pending 才是待处理提示；dismissed / adopted 视为没有；忽略带摘要与确认头", async () => {
    let state = "pending";
    const { transport, calls } = transportWith((op) => (op === "access.template.show" ? { result: { ...wire, state } } : { result: { text: { key: "result.service.current", args: { name: "web" } } } }), { "access.template.dismiss": "standard" });
    const source = createControlTemplateSource(transport);
    expect(await source.show()).toEqual({ role: "member", digest: "d9", version: 3, currentVersion: 4, added: ["notify.list"], dropped: [] });
    await source.dismiss("d9");
    expect(calls.find((c) => c.op === "access.template.dismiss")).toMatchObject({ body: { digest: "d9" }, confirm: "standard:access.template.dismiss" });
    for (state of ["dismissed", "adopted"]) expect(await source.show()).toBeNull();
  });
});

describe("服务的控制服务实现", () => {
  const info = {
    name: "web", home: "services", origin: "managed", runtime: "systemd", ref: { kind: "systemd", systemd: { unit: "airctl-web.service" } }, installed: true, revision: 3, changed_at: 1_766_000_000, run_as: "web", privileged: false, phase: "running",
    native: { systemd: { load_state: "loaded", active_state: "active", sub_state: "running", unit_file_state: "enabled", main_pid: 42, can_reload: false } },
    capabilities: { ops: { start: { ok: false, reason: { key: "err.detail.service.not_while_phase", args: { phase: "running" } } }, stop: { ok: true } }, read: { logs: { ok: true }, stats: { ok: false, reason: { key: "err.detail.systemd.stats_service_only" } } }, ext: { pause: { ok: true }, kill: { ok: false, reason: { key: "err.detail.docker.not_while_status", args: { status: "exited" } } } }, panels: ["docker.top"] },
    desired: { state: "running", enabled: true, policy: "auto" }, ports: null, depends_on: null,
  };
  it("ServiceInfo：能力描述符与原生报告照契约映射；缺相位当 unknown，没有能力描述符就是 null", async () => {
    const { transport } = transportWith(() => ({ result: { services: [info, { ...info, name: "lost", phase: undefined, native: undefined, capabilities: undefined, reason: { key: "err.detail.service.host_agent_unreachable" } }] } }));
    const [web, lost] = await createControlServicesSource(transport, NO_CHANNEL).list();
    expect(web).toMatchObject({ ref: { kind: "systemd", unit: "airctl-web.service" }, runAs: "web", changedAt: 1_766_000_000, ports: [], dependsOn: [], systemd: { unitFileState: "enabled", mainPid: 42, restarts: 0, dropIns: [] } });
    expect(web?.capabilities).toEqual({ ops: { start: { ok: false, reason: { key: "err.detail.service.not_while_phase", args: { phase: "running" } } }, stop: { ok: true, reason: { key: "" } } }, read: { logs: { ok: true, reason: { key: "" } }, stats: { ok: false, reason: { key: "err.detail.systemd.stats_service_only" } } }, ext: { pause: { ok: true, reason: { key: "" } }, kill: { ok: false, reason: { key: "err.detail.docker.not_while_status", args: { status: "exited" } } } }, panels: ["docker.top"] });
    expect(lost).toMatchObject({ phase: "unknown", reason: { key: "err.detail.service.host_agent_unreachable" }, capabilities: null, systemd: null });
  });
  it("新建服务：service.create 的契约只填名字、服务目录位置（根与分组）、说明、启动命令和端口，其余留空交给后端补默认值，带确认头", async () => {
    const { transport, calls } = transportWith(() => ({ result: { op_id: "op-1", text: { key: "result.service.created", args: { name: "api-worker", path: "/aircreach/services/api-worker" } } } }), { "service.create": "standard" });
    await createControlServicesSource(transport, NO_CHANNEL).create(systemdSpec({ name: "api", home: "apps", group: "edge", description: "demo", argv: ["./run.sh", "--x"], ports: [8080] }));
    expect(calls[0]).toMatchObject({
      op: "service.create",
      confirm: "standard:service.create",
      body: {
        name: "api", home: "apps", group: "edge", description: "demo",
        runtime: { kind: "systemd", systemd: { run: { user: "", group: "" }, exec: { argv: ["./run.sh", "--x"], working_dir: "", env: {}, env_paths: {} }, unit: { name: "", restart: "", restart_sec: 0, hardening: "", read_write_paths: [] }, credentials: [] } },
        listen_ports: [8080], monitor: { paths: [], external_deps: [], collect: { enabled: false, metrics: [] }, alerts: [] }, desired: { state: "", policy: "" }, depends_on: [],
      },
    });
  });
  it("service.update 带回完整 spec 与 revision，只附带 monitor；冲突时抛 AIR-CONFLICT", async () => {
    const spec = { name: "api", home: "services", description: "demo", runtime: { kind: "systemd", systemd: { run: { user: "app", group: "app" }, exec: { argv: ["./run.sh"], working_dir: "", env: {}, env_paths: {} }, unit: { name: "airctl-api.service", restart: "on-failure", restart_sec: 5, hardening: "", read_write_paths: [] }, credentials: [] } }, listen_ports: [8080], desired: { state: "running", policy: "auto" }, depends_on: [] };
    const monitor = { enabled: true, paths: ["html"], external_deps: [], collect: { enabled: true, interval_seconds: 30, metrics: ["cpu"], retention_days: 7 }, alerts: [{ metric: "cpu", op: ">", threshold: 0.9, for_seconds: 60 }] };
    const show = {
      info: { name: "api", home: "services", origin: "managed", runtime: "systemd", ref: { kind: "systemd", systemd: { unit: "airctl-api.service" } }, installed: true, revision: 3, changed_at: 1_000, run_as: "app", privileged: false, phase: "running", ports: [8080], depends_on: [] },
      spec,
      monitor: { enabled: false, paths: [], external_deps: [], collect: { enabled: true, metrics: null }, alerts: [{ metric: "up", op: "<", threshold: 1 }] },
      plain: true, grants: [], stale: false,
      expected: { uid: 1000, gid: 1000 },
    };
    const { transport, calls } = transportWith((op, body) => {
      if (op === "service.show") return { result: show };
      if (op === "service.update") {
        if (body.revision !== 3) return { status: 409, error: { code: "AIR-CONFLICT", text: { key: "err.detail.conflict" }, request_id: "r-u" } };
        return { result: { op_id: "u1", text: { key: "result.service.updated", args: { name: "api" } } } };
      }
      return { result: {} };
    }, { "service.update": "standard" });
    const source = createControlServicesSource(transport, NO_CHANNEL);
    const detail = await source.show("api");
    expect(detail.spec).toEqual(spec);
    expect(detail.info.revision).toBe(3);
    expect(detail.monitor).toEqual({ enabled: false, paths: [], externalDeps: [], collect: { enabled: true, intervalSeconds: 0, metrics: [], retentionDays: 0 }, alerts: [{ metric: "up", op: "<", threshold: 1, forSeconds: 0 }] });
    expect(toWireMonitor(detail.monitor)).toEqual({ enabled: false, paths: [], external_deps: [], collect: { enabled: true, metrics: [] }, alerts: [{ metric: "up", op: "<", threshold: 1 }] });
    await source.update({ spec: detail.spec, monitor, revision: detail.info.revision });
    expect(calls.find((c) => c.op === "service.update")).toMatchObject({
      op: "service.update",
      confirm: "standard:service.update",
      body: { spec, monitor, revision: 3 },
    });
    await expect(source.update({ spec: detail.spec, monitor, revision: 2 })).rejects.toMatchObject({ code: "AIR-CONFLICT", status: 409 });
  });

  it("扩展：写是 service.ext.<运行时>.<名字>，只带服务名和填了的参数，带确认头；面板按声明读它的扩展读，表格与日志各整理成自己的形状", async () => {
    const { transport, calls } = transportWith((op) => (op === "service.ext.docker.top" ? { result: { titles: ["PID", "CMD"], processes: [["1", "/run.sh"]] } } : op === "service.ext.docker.logs.export" ? { result: { text: "a\nb", cut: true } } : { result: { op_id: "o", text: { key: "result.service.ext_phase", args: { runtime: "docker", name: "grafana-c", phase: "running" } } } }), { "service.ext.docker.kill": "standard" });
    const source = createControlServicesSource(transport, NO_CHANNEL);
    await source.ext("grafana-c", "service.ext.docker.kill", { signal: "SIGTERM" });
    expect(calls[0]).toMatchObject({ op: "service.ext.docker.kill", body: { name: "grafana-c", signal: "SIGTERM" }, confirm: "standard:service.ext.docker.kill" });
    expect(await source.panel("grafana-c", "docker.top")).toEqual({ kind: "table", columns: ["PID", "CMD"], rows: [["1", "/run.sh"]] });
    expect(await source.panel("grafana-c", "docker.logs")).toEqual({ kind: "logs", text: "a\nb", cut: true });
    expect(calls.slice(1).map((c) => [c.op, c.body])).toEqual([["service.ext.docker.top", { name: "grafana-c" }], ["service.ext.docker.logs.export", { name: "grafana-c" }]]);
    await expect(source.panel("grafana-c", "no.such")).rejects.toThrow("unknown panel");
  });
  it("候选：已认领它的服务与 Docker 细节（项目、镜像、状态、成员）照契约映射；没列出的运行时带原因", async () => {
    const wire = { source: "compose", ref: { kind: "docker", docker: { name: "", id: "", project: "shop" } }, summary: { key: "result.candidate.summary.compose", args: { running: "2", total: "2" } }, service: "shop", docker: { project: "shop", status: "running", members: [{ name: "shop-web-1" }, { name: "shop-db-1" }] } };
    const { transport } = transportWith(() => ({ result: { candidates: [wire, { source: "container", ref: { kind: "docker", docker: { name: "redis", id: "r1" } }, summary: { key: "result.candidate.summary.container", args: { state: "running", image: "redis:7" } }, docker: { image: "redis:7", status: "running" } }], runtimes: null } }));
    const list = await createControlServicesSource(transport, NO_CHANNEL).candidates();
    expect(list.candidates.map((c) => [c.source, c.service, c.docker])).toEqual([
      ["compose", "shop", { project: "shop", image: "", status: "running", members: ["shop-web-1", "shop-db-1"] }],
      ["container", "", { project: "", image: "redis:7", status: "running", members: [] }],
    ]);
    expect(list.runtimes).toEqual([]);
  });
  it("日志带 tail / since / cursor；生命周期动作是 service.<动作>，带确认头", async () => {
    const { transport, calls } = transportWith((op) => (op === "service.logs" ? { result: { lines: [{ at: 1, text: "x" }], cursor: "c2", cut: true } } : { result: { op_id: "o", text: { key: "result.service.lifecycle", args: { verb: "restart", name: "web", phase: "running" } } } }), { "service.restart": "standard" });
    const source = createControlServicesSource(transport, NO_CHANNEL);
    expect(await source.logs("web", { cursor: "c1" })).toEqual({ lines: [{ at: 1, text: "x" }], cursor: "c2", cut: true });
    await source.logs("web", { tail: 500 });
    await source.act("web", "restart");
    expect(calls.map((c) => [c.op, c.body])).toEqual([
      ["service.logs", { name: "web", tail: 0, since: 0, cursor: "c1" }],
      ["service.logs", { name: "web", tail: 500, since: 0, cursor: "" }],
      ["service.restart", { name: "web" }],
    ]);
    expect(calls[2]?.confirm).toBe("standard:service.restart");
  });
  it("收养：预览是 dry run 不带摘要，正式请求带回预览摘要", async () => {
    const spec = { name: "grafana", home: "services", description: "看板", runtime: { kind: "systemd", systemd: { unit: { name: "grafana-server.service" } } }, listen_ports: [], desired: { state: "running", policy: "observe" }, depends_on: null };
    const { transport, calls } = transportWith((_op, body) => ({ result: { ...(body.dry_run ? {} : { op_id: "op-9" }), text: { key: "result.adopt.preview", args: { what: "unit grafana-server.service", name: "grafana" } }, preview: "p1", spec, steps: ["service.register"] } }), { "service.adopt": "standard" });
    const source = createControlServicesSource(transport, NO_CHANNEL);
    const req = { source: "unit", ref: { kind: "systemd", unit: "grafana-server.service", container: "", containerId: "", project: "" }, process: null, env: [], name: "grafana", home: "", group: "" };
    const preview = await source.previewAdopt(req);
    expect(preview).toEqual({ text: { key: "result.adopt.preview", args: { what: "unit grafana-server.service", name: "grafana" } }, preview: "p1", opId: "", spec: { home: "services", group: "", description: "看板", desired: { state: "running", enabled: null, policy: "observe" }, dependsOn: [], unit: "grafana-server.service", container: "", containerId: "", project: "", restart: "" }, exec: null, process: null, notes: [], steps: ["service.register"] });
    expect((await source.adopt(req, preview.preview)).opId).toBe("op-9");
    expect(calls.map((c) => c.body)).toEqual([
      { source: "unit", ref: { kind: "systemd", systemd: { unit: "grafana-server.service" } }, name: "grafana", dry_run: true, preview: "" },
      { source: "unit", ref: { kind: "systemd", systemd: { unit: "grafana-server.service" } }, name: "grafana", dry_run: false, preview: "p1" },
    ]);
  });
  it("收养容器：引用写成 docker 形式，契约里的容器名、完整 ID 和重启策略原样带回", async () => {
    const spec = { name: "watchtower", description: "", runtime: { kind: "docker", docker: { container: "watchtower", id: "5a0b7c3d2e19ffff", restart: "unless-stopped" } }, listen_ports: [], desired: { state: "running", policy: "observe" }, depends_on: null };
    const { transport, calls } = transportWith(() => ({ result: { text: { key: "result.adopt.preview", args: { what: "container watchtower", name: "watchtower" } }, preview: "p2", spec } }), { "service.adopt": "standard" });
    const source = createControlServicesSource(transport, NO_CHANNEL);
    const preview = await source.previewAdopt({ source: "container", ref: { kind: "docker", unit: "", container: "watchtower", containerId: "5a0b7c3d2e19", project: "" }, process: null, env: [], name: "watchtower", home: "", group: "" });
    expect(preview.spec).toEqual({ home: "", group: "", description: "", desired: { state: "running", enabled: null, policy: "observe" }, dependsOn: [], unit: "", container: "watchtower", containerId: "5a0b7c3d2e19ffff", project: "", restart: "unless-stopped" });
    expect(calls[0]?.body).toEqual({ source: "container", ref: { kind: "docker", docker: { name: "watchtower", id: "5a0b7c3d2e19" } }, name: "watchtower", dry_run: true, preview: "" });
  });
  it("收养进程：请求带 pid 与启动时刻、只带环境变量名；回答里的环境变量是脱敏的，前端只留名字；计划步骤和 cgroup 照后端", async () => {
    const wireProcess = { process: { pid: 4242, start: 91338201 }, cgroup: "/user.slice/user-1001.slice/session-3.scope", user: "deploy", group: "deploy", uid: 1001, gid: 1001, exe: "/usr/bin/node", argv: ["node", "server.js"], cwd: "/aircreach/apps/edge/api", age_sec: 93784, tree: [4243], ports: [3000], stdout: "/var/log/api.log", stderr: "/var/log/api.log", env_names: ["NODE_ENV", "TOKEN"] };
    const spec = { name: "api", home: "apps", group: "edge", description: "", runtime: { kind: "systemd", systemd: { run: { user: "deploy", group: "deploy" }, exec: { argv: ["/usr/bin/node", "server.js"], working_dir: "", env: { NODE_ENV: "<redacted>" }, env_paths: {} }, unit: { name: "airctl-api.service" } } }, listen_ports: [3000], desired: { state: "running", enabled: true, policy: "auto" }, depends_on: null };
    const { transport, calls } = transportWith((op) => ({ result: op === "service.candidates" ? { candidates: [{ source: "process", ref: { kind: "" }, process: wireProcess, summary: { key: "result.candidate.summary.process", args: { exe: "/usr/bin/node", user: "deploy", pid: "4242" } }, blocked: { key: "result.candidate.blocked.managed", args: { manager: "pm2" } } }] } : { text: { key: "result.adopt.preview", args: { what: "process 4242", name: "api" } }, preview: "p3", spec, process: wireProcess, notes: [{ key: "result.adopt.note.downtime", args: { pid: "4242", descendants: "1", unit: "airctl-api.service" } }], steps: ["service.register", "unit.dropin.apply", "service.enable", "process.stop", "service.start"] } }), { "service.adopt": "standard" });
    const source = createControlServicesSource(transport, NO_CHANNEL);
    const cand = (await source.candidates()).candidates[0];
    if (!cand) throw new Error("no candidate");
    expect(cand).toMatchObject({ source: "process", blocked: { key: "result.candidate.blocked.managed", args: { manager: "pm2" } }, process: { pid: 4242, start: 91338201, user: "deploy", cgroup: "/user.slice/user-1001.slice/session-3.scope", envNames: ["NODE_ENV", "TOKEN"], ports: [3000], tree: [4243] } });
    const preview = await source.previewAdopt({ source: "process", ref: cand.ref, process: { pid: 4242, start: 91338201 }, env: ["NODE_ENV"], name: "api", home: "apps", group: "edge" });
    expect(preview.exec).toEqual({ argv: ["/usr/bin/node", "server.js"], workingDir: "", user: "deploy", group: "deploy", envNames: ["NODE_ENV"] });
    expect(preview.notes).toEqual([{ key: "result.adopt.note.downtime", args: { pid: "4242", descendants: "1", unit: "airctl-api.service" } }]);
    expect(preview.process?.pid).toBe(4242);
    expect(preview.steps).toEqual(["service.register", "unit.dropin.apply", "service.enable", "process.stop", "service.start"]);
    expect(JSON.stringify(preview)).not.toContain("redacted");
    expect(calls.at(-1)?.body).toEqual({ source: "process", ref: { kind: "" }, process: { pid: 4242, start: 91338201 }, env: ["NODE_ENV"], name: "api", home: "apps", group: "edge", dry_run: true, preview: "" });
  });
  it("运行时探测读 runtime.list；启动运行时是 runtime.start，带确认头", async () => {
    const { transport, calls } = transportWith((op) => (op === "runtime.list" ? { result: { runtimes: { systemd: { state: "ready", endpoint: "system bus" }, docker: { state: "not_installed", reason: { key: "err.detail.docker.not_installed", args: { socket: "/run/docker.sock", engine: "docker.service", socket_unit: "docker.socket" } } } } } } : { result: { op_id: "o", text: { key: "result.runtime.started", args: { runtime: "docker" } } } }), { "runtime.start": "standard" });
    const source = createControlRuntimesSource(transport);
    expect(await source.list()).toEqual({ systemd: { state: "ready", version: "", endpoint: "system bus", reason: { key: "" }, flavor: "", unsupported: {} }, docker: { state: "not_installed", version: "", endpoint: "", reason: { key: "err.detail.docker.not_installed", args: { socket: "/run/docker.sock", engine: "docker.service", socket_unit: "docker.socket" } }, flavor: "", unsupported: {} } });
    await source.start("docker");
    expect(calls[1]).toMatchObject({ op: "runtime.start", body: { runtime: "docker" }, confirm: "standard:runtime.start" });
  });
  it("compose 文件、ACBK 备份恢复、镜像检查、模板：op 与请求体照契约，写带确认头", async () => {
    const { transport, calls } = transportWith(
      (op) => ({ result: op === "service.backup" ? { op_id: "o", detail: { snapshot_id: "snap-1" } } : op === "service.template.list" ? { templates: [{ id: "redis", description: "d", spec: { name: "" } }] } : op === "service.compose.history" ? { versions: [] } : op === "backup.policy.list" ? { policies: [] } : op === "backup.snapshot.list" ? { snapshots: [] } : op === "service.ext.docker.image.check" ? { image: "redis:7", local: ["redis@sha256:1"], remote: "sha256:2", update: true } : {} }),
      { "service.compose.set": "critical", "service.compose.import": "standard", "service.backup": "standard", "service.restore": "critical" },
    );
    const source = createControlServicesSource(transport, NO_CHANNEL);
    expect((await source.templates()).map((t) => t.id)).toEqual(["redis"]);
    await source.composeHistory("shop");
    await source.composeShow("shop", 2);
    await source.composeFiles("shop");
    await source.composeImport("shop", "");
    await source.composePreview({ name: "shop", path: "/srv/shop/compose.yaml", text: "services: {}\n" });
    await source.composeSet({ name: "shop", path: "/srv/shop/compose.yaml", text: "services: {}\n", expect_revision: 2 });
    await source.backups("g");
    expect(await source.backup("g", "pol-1", [])).toBe("snap-1");
    await source.restore("g", "snap-1", ["/data"]);
    expect(await source.imageCheck("g")).toMatchObject({ update: true, remote: "sha256:2" });
    expect(calls.map((c) => [c.op, c.body, c.confirm ?? ""])).toEqual([
      ["service.template.list", {}, ""],
      ["service.compose.history", { name: "shop" }, ""],
      ["service.compose.show", { name: "shop", revision: 2 }, ""],
      ["service.ext.docker.compose.files", { name: "shop" }, ""],
      ["service.compose.import", { name: "shop" }, "standard:service.compose.import"],
      ["service.compose.preview", { name: "shop", path: "/srv/shop/compose.yaml", text: "services: {}\n" }, ""],
      ["service.compose.set", { name: "shop", path: "/srv/shop/compose.yaml", text: "services: {}\n", expect_revision: 2 }, "critical:service.compose.set"],
      ["backup.policy.list", {}, ""],
      ["backup.snapshot.list", {}, ""],
      ["service.backup", { name: "g", policy_id: "pol-1", mounts: [] }, "standard:service.backup"],
      ["service.restore", { name: "g", snapshot_id: "snap-1", mounts: ["/data"], remaps: [] }, "critical:service.restore"],
      ["service.ext.docker.image.check", { name: "g" }, ""],
    ]);
  });
  it("容器备份列表：无绑定策略时严格返回空列表，多节点同名容器按当前宿主机 node_id 隔离", async () => {
    const policies = [
      { id: "pol-hub-ctrl", name: "hub", source_kind: "hub_control", source_spec: {}, target_id: "t1" },
      { id: "pol-hub-web", name: "hub-web", source_kind: "service_docker", source_spec: { service_name: "web" }, target_id: "t1" },
      { id: "pol-node-a-web", name: "a-web", source_kind: "service_docker", node_id: "node-a", source_spec: { service_name: "web" }, target_id: "t1" },
      { id: "pol-node-b-web", name: "b-web", source_kind: "service_docker", node_id: "node-b", source_spec: { service_name: "web" }, target_id: "t1" },
    ];
    const snapshots = [
      { id: "snap-hub-ctrl", policy_id: "pol-hub-ctrl", verify_state: "verified_integrity", ciphertext_bytes: 100, created_at: 1 },
      { id: "snap-hub-web", policy_id: "pol-hub-web", verify_state: "verified_integrity", ciphertext_bytes: 100, created_at: 2 },
      { id: "snap-node-a-web", policy_id: "pol-node-a-web", verify_state: "verified_integrity", ciphertext_bytes: 100, created_at: 3 },
      { id: "snap-node-b-web", policy_id: "pol-node-b-web", verify_state: "verified_integrity", ciphertext_bytes: 100, created_at: 4 },
    ];
    const { transport } = transportWith((op) => ({
      result: op === "backup.policy.list" ? { policies } : op === "backup.snapshot.list" ? { snapshots } : {},
    }));

    // 未绑定策略的容器绝不回退展示全集群或 hub_control 快照
    const hubSrc = createControlServicesSource(transport, NO_CHANNEL, () => null);
    expect(await hubSrc.backups("unbound-app")).toEqual([]);
    expect((await hubSrc.backupPolicies("web")).map((p) => p.id)).toEqual(["pol-hub-web"]);
    expect((await hubSrc.backups("web")).map((s) => s.id)).toEqual(["snap-hub-web"]);

    // 切换到 node-a 时仅返回 node-a 的同名容器策略与快照
    const nodeASrc = createControlServicesSource(transport, NO_CHANNEL, () => "node-a");
    expect((await nodeASrc.backupPolicies("web")).map((p) => p.id)).toEqual(["pol-node-a-web"]);
    expect((await nodeASrc.backups("web")).map((s) => s.id)).toEqual(["snap-node-a-web"]);
  });

  it("运行时扩展：磁盘占用、引擎配置读与预演是运行时作用域的读，写带填了的参数与确认头", async () => {
    const { transport, calls } = transportWith((op) => ({ result: op.endsWith(".df") ? { images: { count: 1, active: 1, size: 10, reclaimable: 0 } } : op.endsWith(".engine.show") ? { path: "/etc/docker/daemon.json", exists: false, config: {} } : op.endsWith(".engine.preview") ? { changes: [{ field: "debug", from: "", to: "true" }], restart: true, warning: { key: "reason.docker.engine_restart", args: { unit: "docker.service" } } } : { op_id: "o", text: { key: "result.runtime.ext_applied", args: { runtime: "docker", name: "engine.set" } } } }), { "runtime.ext.docker.engine.set": "critical", "runtime.ext.docker.volume.create": "standard" });
    const source = createControlRuntimesSource(transport);
    expect((await source.disk()).images?.size).toBe(10);
    expect(await source.engine()).toMatchObject({ exists: false, other: [] });
    expect(await source.previewEngine({ debug: true })).toEqual({ changes: [{ field: "debug", from: "", to: "true" }], restart: true, warning: { key: "reason.docker.engine_restart", args: { unit: "docker.service" } } });
    await source.ext("runtime.ext.docker.engine.set", { debug: true });
    await source.ext("runtime.ext.docker.volume.create", { volume: "pgdata" });
    expect(calls.map((c) => [c.op, c.body, c.confirm ?? ""])).toEqual([
      ["runtime.ext.docker.df", {}, ""],
      ["runtime.ext.docker.engine.show", {}, ""],
      ["runtime.ext.docker.engine.preview", { debug: true }, ""],
      ["runtime.ext.docker.engine.set", { debug: true }, "critical:runtime.ext.docker.engine.set"],
      ["runtime.ext.docker.volume.create", { volume: "pgdata" }, "standard:runtime.ext.docker.volume.create"],
    ]);
  });
  it("网络与卷的清单读 runtime.docker.inventory（users 原样带上）；删除网络、卷写运行时扩展，参数是清单里的名字，带确认头", async () => {
    const inventory = { images: [], networks: [{ id: "n1", name: "shop_default", driver: "bridge", scope: "local", internal: false, builtin: false, created_at: 0, labels: {}, options: {}, subnets: [], users: ["shop-db-1"] }], volumes: [{ name: "pgdata", driver: "local", scope: "local", mountpoint: "/v", created_at: 1, labels: {}, options: {}, users: [] }] };
    const { transport, calls } = transportWith((op) => (op === "runtime.docker.inventory" ? { result: inventory } : { result: { op_id: "o", text: { key: "result.runtime.ext_applied", args: { runtime: "docker", name: "network" } } } }), { "runtime.ext.docker.network.remove": "standard", "runtime.ext.docker.volume.remove": "critical" });
    const source = createControlRuntimesSource(transport);
    expect(await source.inventory()).toEqual(inventory);
    await source.ext("runtime.ext.docker.network.remove", { network: "shop_default" });
    await source.ext("runtime.ext.docker.volume.remove", { volume: "pgdata" });
    expect(calls.map((c) => [c.op, c.body, c.confirm ?? ""])).toEqual([
      ["runtime.docker.inventory", {}, ""],
      ["runtime.ext.docker.network.remove", { network: "shop_default" }, "standard:runtime.ext.docker.network.remove"],
      ["runtime.ext.docker.volume.remove", { volume: "pgdata" }, "critical:runtime.ext.docker.volume.remove"],
    ]);
  });
  it("容器服务：ref.docker 与 native.docker 映射成容器名、镜像、端口、挂载", async () => {
    const info = {
      name: "grafana", home: "", origin: "registered", runtime: "docker", ref: { kind: "docker", docker: { name: "grafana", id: "3f2a" } }, installed: true, revision: 1, run_as: "", privileged: false, phase: "running", reason: { key: "" },
      native: { docker: { id: "3f2a", name: "grafana", status: "running", exit_code: 0, oom_killed: false, restart_count: 2, restart: "always", image: "grafana/grafana:11", image_id: "sha256:ab", started_at: "2026-12-15T08:00:00Z", ports: [{ container_port: 3000, proto: "tcp", host_ip: "", host_port: 3001 }], mounts: null, networks: ["bridge"], labels: null } },
      capabilities: { ops: { start: { ok: false, reason: { key: "err.detail.service.registered", args: { name: "grafana" } } } }, read: {} }, ports: [], depends_on: null, target: "", note: "",
    };
    const { transport } = transportWith(() => ({ result: { services: [info] } }));
    const [c] = await createControlServicesSource(transport, NO_CHANNEL).list();
    expect(c).toMatchObject({ ref: { kind: "docker", unit: "", container: "grafana", containerId: "3f2a" }, systemd: null, docker: { health: "", restartCount: 2, image: "grafana/grafana:11", ports: [{ containerPort: 3000, proto: "tcp", hostIp: "", hostPort: 3001 }], mounts: [], labels: {} } });
  });
});

describe("系统信息的控制服务实现", () => {
  it("读 system.config.show：配置文件设置与内部通道证书代次，没有内部通道时给空表", async () => {
    const wire = {
      agent: { root: "/srv/airctl", socket: "/run/airctl/api.sock", unit_dir: "/etc/systemd/system", control_unit: "airctl-ctl.service", control_user: "airctl-ctl" },
      control: { configured: true, session_ttl_seconds: 43200, read_only: true, channel_mode: "tcp", channel_listen: "127.0.0.1:7000", oidc_issuer: "", remote_cli_listen: "", remote_cli_session_ttl_seconds: 0 },
      channels: null,
    };
    const { transport, calls } = transportWith(() => ({ result: wire }));
    const info = await createControlSystemSource(transport).show();
    expect(calls.map((c) => c.op)).toEqual(["system.config.show"]);
    expect(info).toMatchObject({ agent: { unitDir: "/etc/systemd/system", controlUser: "airctl-ctl" }, control: { readOnly: true, channelMode: "tcp", sessionTtl: 43200 }, channels: [] });
  });
});

describe("设置的控制服务实现", () => {
  it("非管理员：system.show 被拒时只用 Public 项；未知键丢弃；写后重取快照并带确认头", async () => {
    const { transport, calls } = transportWith((op) => (op === "setting.system.show" ? { status: 403, error: { code: "AIR-DENIED", text: { key: "err.detail.denied" }, request_id: "" } } : op === "setting.show" ? { result: show } : { result: {} }), { "setting.system.set": "critical" });
    const source = createControlSettingSource(transport);
    const snap = await source.show();
    expect(snap.values).toEqual({ "ui.theme": "glass" });
    expect(snap.locks["ui.confirm_hold_ms"]).toEqual({ lock: undefined, floor: 1500, updatedBy: "admin", updatedAt: 1_765_000_000 });
    expect(snap.systemValues).toEqual({ "plugin.allow_forms": false });
    await source.setSystem("plugin.allow_forms", true).catch(() => undefined);
    expect(calls.find((c) => c.op === "setting.system.set")).toMatchObject({ body: { key: "plugin.allow_forms", value: true }, confirm: "critical:setting.system.set" });
  });
  it("目录：digest 未变时不重发；后端错误转成 SettingRejected", async () => {
    const { transport } = transportWith((op, body) => (op === "setting.catalog" ? { result: body.digest === "d1" ? { digest: "d1", unchanged: true } : { digest: "d1", unchanged: false, items: [], categories: {} } } : { status: 400, error: { code: "AIR-INVALID", text: { key: "err.detail.host.invalid_params" } } }));
    const source = createControlSettingSource(transport);
    expect(await source.catalog("d1")).toEqual({ unchanged: true, digest: "d1" });
    expect(await source.catalog()).toMatchObject({ unchanged: false });
    await expect(source.set("ui.theme", "x")).rejects.toBeInstanceOf(SettingRejected);
  });
});

describe("通知的控制服务实现（后端现有 notify.*）", () => {
  it("count / list / read", async () => {
    const { transport, calls } = transportWith((op) => (op === "notify.count" ? { result: { total: 2, unread: 1 } } : op === "notify.list" ? { result: { notifications: [{ id: 1, topic: "t", severity: "warning", subject: "s", title: { key: "notify.secret.rotated.title", args: { name: "db" } }, body: { key: "" }, count: 1, last_at: 5, read: false }] } } : { result: { changed: 1 } }));
    const n = createControlNotificationSource(transport);
    expect(await n.count()).toEqual({ total: 2, unread: 1 });
    expect((await n.list(50))[0]).toMatchObject({ id: 1, lastAt: 5, read: false, title: { key: "notify.secret.rotated.title", args: { name: "db" } } });
    await n.read([1]);
    expect(calls.at(-1)).toMatchObject({ op: "notify.read", body: { ids: [1] } });
  });
});

describe("权限说明的控制服务实现（后端现有 access.explain）", () => {
  it("按契约读 decision 与 trace，可以问别的账号", async () => {
    const { transport, calls } = transportWith(() => ({ result: { account: "li", op: "service.stop", resource: "", decision: { allow: false, rule: "", reason_code: "no-role", detail: "no role grants service.stop", scope: "", roles: ["member"], authz_revision: 9 }, trace: [{ key: "trace.class", args: { class: "service-op" } }] } }));
    const e = await createControlFactSource(transport).explain({ op: "service.stop", account: "li" });
    expect(calls[0]).toMatchObject({ op: "access.explain", body: { account: "li", op: "service.stop", resource: "" } });
    expect(e).toEqual({ allow: false, rule: "", reasonCode: "no-role", roles: ["member"], trace: [{ key: "trace.class", args: { class: "service-op" } }] });
  });
});

describe("发现与行为监控的控制服务实现", () => {
  const root = { name: "services", path: "/aircreach/services", pattern: "{service}", mode: "managed", monitor_default: true, ignore: [".*", "*.md"], default: true, builtin: true };
  const watch = { name: "legacy", path: "/opt/legacy", pattern: "{group}/{service}", mode: "watch", monitor_default: false, ignore: null, default: false, builtin: false };
  it("走 service.discovery / service.monitor 操作名，时间戳换成秒，检查带 window_seconds", async () => {
    const { transport, calls } = transportWith((op) => {
      if (op === "service.discovery.items")
        return {
          result: {
            roots: [root, watch],
            items: [
              { path: "/aircreach/services/web", root: "services", name: "web", category: "service", rule: "R2", services: ["web"], uid: 1, gid: 1, mode: 0o755, is_dir: true, first_seen: 2000, last_seen: 4000 },
              { path: "/opt/legacy/team/app", root: "legacy", group: "team", name: "app", category: "unregistered", rule: "R5", severity: "info", uid: 0, gid: 0, mode: 0o700, is_dir: true, first_seen: 1000, last_seen: 4000 },
            ],
            objects: [{ key: "compose/shop", kind: "compose", name: "shop", project: "shop", anchors: ["/aircreach/services/shop"], rule: "R6", service: "shop" }],
            last_scan: { mode: "full", started_at: 1000, finished_at: 1500, complete: true, entries: 1, findings: 0 },
          },
        };
      if (op === "service.monitor.findings") return { result: { findings: [{ id: 9, kind: "unregistered", subject: "/x", detail: "d", severity: "warning", declared: false, first_seen: 2000, last_seen: 4000, resolved_at: 0 }] } };
      if (op === "service.monitor.scan") return { result: { mode: "full", started_at: 5000, finished_at: 6000, complete: true, entries: 2, findings: 1 } };
      if (op === "service.monitor.check") return { result: { service: "web", status: "pass", checks: [{ name: "unit", status: "pass", detail: "ok" }] } };
      if (op === "service.monitor.observe") return { result: { path: "/srv", status: "pass", checks: [] } };
      if (op === "service.monitor.query") return { result: { name: "web", since: 4000, until: 10000, series: [{ metric: "cpu", unit: "cores", points: [{ at: 8000, measure: 1.5 }] }, { metric: "memory", unit: "bytes", points: null }] } };
      if (op === "service.monitor.catalog") return { result: { metrics: [{ name: "cpu", unit: "cores", source: "sample", counter: false }], default_metrics: ["cpu"], aggs: ["avg", "rate"], ops: [">", "<"], limits: { default_interval_seconds: 60, min_interval_seconds: 10, max_interval_seconds: 3600, default_retention_days: 7, max_retention_days: 90, max_alerts: 16, max_for_seconds: 86400 } } };
      if (op === "service.monitor.alerts") return { result: { alerts: [{ service: "web", rule: { metric: "cpu", op: ">", threshold: 0.9, for_seconds: 60 }, measure: 1.2, since: 7000 }] } };
      return { result: {} };
    }, { "service.monitor.scan": "standard" });
    const source = createControlDiscoverySource(transport);
    const alertsSource = createControlServiceAlertsSource(transport);
    const items = await source.items();
    expect(items.roots.map((r) => [r.name, r.mode, r.monitorDefault, r.builtin, r.ignore])).toEqual([["services", "managed", true, true, [".*", "*.md"]], ["legacy", "watch", false, false, []]]);
    expect(items.items[0]).toMatchObject({ path: "/aircreach/services/web", root: "services", group: "", category: "service", rule: "R2", services: ["web"], object: "", severity: "", firstSeen: 2, lastSeen: 4 });
    expect(items.items[1]).toMatchObject({ root: "legacy", group: "team", category: "unregistered", rule: "R5", services: [], severity: "info" });
    expect(items.objects).toEqual([{ key: "compose/shop", kind: "compose", name: "shop", project: "shop", anchors: ["/aircreach/services/shop"], rule: "R6", service: "shop", reason: "" }]);
    expect(items.lastScan).toMatchObject({ startedAt: 1, finishedAt: 1, complete: true });
    expect((await source.findings(true))[0]).toMatchObject({ id: 9, kind: "unregistered", firstSeen: 2, resolvedAt: 0 });
    expect(await source.scan(managedScope())).toMatchObject({ mode: "full", startedAt: 5, findings: 1 });
    await source.scan({ all: false, roots: ["legacy"], runtimes: ["docker"], path: "/opt/legacy" });
    await source.scan({ all: true, roots: ["ignored"], runtimes: [], path: "" });
    expect(await source.check("web")).toEqual({ service: "web", status: "pass", checks: [{ name: "unit", status: "pass", detail: "ok" }] });
    expect(await source.observe("/srv")).toEqual({ path: "/srv", status: "pass", checks: [] });
    expect(await alertsSource.query("web", { metrics: ["cpu", "memory"], lastSeconds: 3600, stepSeconds: 30, agg: "avg" })).toEqual({ since: 4, until: 10, series: [{ metric: "cpu", unit: "cores", points: [{ at: 8, value: 1.5 }] }, { metric: "memory", unit: "bytes", points: [] }] });
    expect(await alertsSource.catalog()).toMatchObject({ metrics: [{ name: "cpu", unit: "cores", counter: false }], defaultMetrics: ["cpu"], limits: { defaultIntervalSeconds: 60, minIntervalSeconds: 10, maxAlerts: 16 } });
    expect(await alertsSource.alerts()).toEqual([{ service: "web", rule: { metric: "cpu", op: ">", threshold: 0.9, forSeconds: 60 }, measure: 1.2, since: 7 }]);
    expect(calls.map((c) => c.op)).toEqual(["service.discovery.items", "service.monitor.findings", "service.monitor.scan", "service.monitor.scan", "service.monitor.scan", "service.monitor.check", "service.monitor.observe", "service.monitor.query", "service.monitor.catalog", "service.monitor.alerts"]);
    expect(calls.filter((c) => c.op === "service.monitor.scan").map((c) => c.body)).toEqual([{}, { roots: ["legacy"], runtimes: ["docker"], path: "/opt/legacy" }, { all: true }]);
    expect(calls.find((c) => c.op === "service.monitor.query")?.body).toEqual({ name: "web", metrics: ["cpu", "memory"], last_seconds: 3600, step_seconds: 30, agg: "avg" });
    expect(calls.find((c) => c.op === "service.discovery.items")?.body).toEqual({ category: "", root: "" });
    expect(calls.find((c) => c.op === "service.monitor.check")?.body).toEqual({ name: "web", window_seconds: 10 });
    expect(calls.find((c) => c.op === "service.monitor.scan")?.confirm).toBe("standard:service.monitor.scan");
  });
  it("服务根配置读写照契约（monitor_default、ignore 原样往返）；自动发现的 pending / ignore / run 照契约映射", async () => {
    const { transport, calls } = transportWith((op, body) => {
      if (op === "service.discovery.config.get") return { result: { roots: [root, watch] } };
      if (op === "service.discovery.config.set") return { result: { roots: body.roots } };
      if (op === "service.discovery.pending")
        return {
          result: {
            mode: "suggest", ready: true, last_run: 1_766_000_000,
            items: [
              { key: "compose/shop", kind: "compose", name: "shop", service: "shop", outcome: "pending", rule: "pending", reason: "mode is suggest", status: "running", members: ["shop-web-1"], anchors: ["/aircreach/services/shop"], source: "docker", roots: ["services"], stable_at: 1_765_999_000 },
              { key: "container/redis", kind: "container", name: "redis", service: "redis", outcome: "registered", status: "gone", image: "redis:7", missing_since: 1_765_990_000 },
            ],
          },
        };
      if (op === "service.discovery.ignore") return { result: { ignored: body.unignore ? [] : ["compose/shop"] } };
      if (op === "service.discovery.run") return { result: { mode: "auto", ready: true, registered: ["shop"], refreshed: null, removed: ["redis"], pending: 0, skipped: 1, errors: ["container x: inspect failed"] } };
      return { result: {} };
    }, { "service.discovery.config.set": "critical", "service.discovery.ignore": "standard", "service.discovery.run": "standard" });
    const svcSource = createControlServicesSource(transport, { open: () => { throw new Error("unused"); } });
    const source = createControlDiscoverySource(transport);
    const roots = await svcSource.roots();
    expect(roots[1]).toEqual({ name: "legacy", path: "/opt/legacy", pattern: "{group}/{service}", mode: "watch", monitorDefault: false, ignore: [], default: false, builtin: false });
    await svcSource.setRoots(roots);
    expect(calls[1]).toMatchObject({ op: "service.discovery.config.set", confirm: "critical:service.discovery.config.set" });
    expect(calls[1]?.body).toEqual({ roots: [{ name: "services", path: "/aircreach/services", pattern: "{service}", mode: "managed", monitor_default: true, ignore: [".*", "*.md"], default: true, builtin: true }, { name: "legacy", path: "/opt/legacy", pattern: "{group}/{service}", mode: "watch", monitor_default: false, ignore: [], default: false, builtin: false }] });
    const pending = await source.pending();
    expect(pending).toMatchObject({ mode: "suggest", ready: true, lastRun: 1_766_000_000 });
    expect(pending.items).toEqual([
      { key: "compose/shop", kind: "compose", name: "shop", service: "shop", outcome: "pending", rule: "pending", reason: "mode is suggest", status: "running", image: "", members: ["shop-web-1"], anchors: ["/aircreach/services/shop"], source: "docker", roots: ["services"], stableAt: 1_765_999_000, missingSince: 0 },
      { key: "container/redis", kind: "container", name: "redis", service: "redis", outcome: "registered", rule: "", reason: "", status: "gone", image: "redis:7", members: [], anchors: [], source: "", roots: [], stableAt: 0, missingSince: 1_765_990_000 },
    ]);
    expect(await source.ignore("compose/shop", false)).toEqual(["compose/shop"]);
    expect(await source.ignore("compose/shop", true)).toEqual([]);
    expect(await source.runDiscovery()).toEqual({ mode: "auto", ready: true, registered: ["shop"], refreshed: [], removed: ["redis"], pending: 0, skipped: 1, errors: ["container x: inspect failed"] });
    expect(calls.slice(3).map((c) => [c.op, c.body, c.confirm])).toEqual([
      ["service.discovery.ignore", { key: "compose/shop" }, "standard:service.discovery.ignore"],
      ["service.discovery.ignore", { key: "compose/shop", unignore: true }, "standard:service.discovery.ignore"],
      ["service.discovery.run", {}, "standard:service.discovery.run"],
    ]);
  });
});
