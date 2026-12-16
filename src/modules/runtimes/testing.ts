import type { DiskUsage, EnginePreview, EngineShow, RuntimeStatus, RuntimesSource } from "./source";
import type { ExtArgs } from "../services/ext";
import type { ExtEngineConfig } from "../../contract/contract";

export function runtimeStatus(state: string, p: Partial<RuntimeStatus> = {}): RuntimeStatus {
  return { state, version: "", endpoint: "", reason: "", flavor: "", unsupported: {}, ...p };
}

export function diskUsage(): DiskUsage {
  return {
    images: { count: 14, active: 6, size: 6_420_000_000, reclaimable: 2_910_000_000 },
    containers: { count: 9, active: 6, size: 182_000_000, reclaimable: 31_000_000 },
    volumes: { count: 7, active: 5, size: 3_870_000_000, reclaimable: 412_000_000 },
    build_cache: { count: 38, active: 0, size: 1_120_000_000, reclaimable: 1_120_000_000 },
  };
}

export function engineShow(config: ExtEngineConfig = { log_driver: "json-file", log_max_size: "10m", log_max_file: 3 }): EngineShow {
  return { path: "/etc/docker/daemon.json", exists: true, config, other: ["data-root", "insecure-registries"] };
}

/**
 * 运行时替身：内存里的探测结果；写操作记在 calls 里。引擎配置的预演按“现在的配置”逐项比较，
 * 警告键照后端：现在没开 live-restore 用 reason.docker.engine_restart，开着用 engine_restart_live。
 */
export function createTestRuntimesSource(init: { runtimes?: Record<string, RuntimeStatus>; engine?: EngineShow; disk?: DiskUsage } = {}) {
  const fields = (c: ExtEngineConfig): Record<string, string> =>
    Object.fromEntries(Object.entries(c).flatMap(([k, v]) => (v === undefined || v === false || v === 0 || v === "" || (Array.isArray(v) && v.length === 0) ? [] : [[k, Array.isArray(v) ? v.join(",") : String(v)]])));
  const self = {
    calls: [] as string[],
    now: { ...(init.runtimes ?? { systemd: runtimeStatus("ready", { endpoint: "system bus" }) }) } as Record<string, RuntimeStatus>,
    engineNow: init.engine ?? engineShow(),
    async list() {
      return self.now;
    },
    async start(kind: string) {
      self.calls.push("runtime.start " + kind);
      self.now = { ...self.now, [kind]: runtimeStatus("ready") };
    },
    async ext(op: string, args: ExtArgs) {
      self.calls.push(op.replace(/^runtime\.ext\.[a-z]+\./, "ext ") + (Object.keys(args).length ? " " + JSON.stringify(args) : ""));
      if (op.endsWith(".engine.set")) self.engineNow = { ...self.engineNow, config: args as ExtEngineConfig };
    },
    async disk() {
      return init.disk ?? diskUsage();
    },
    async engine() {
      return self.engineNow;
    },
    async previewEngine(args: ExtArgs): Promise<EnginePreview> {
      self.calls.push("preview " + JSON.stringify(args));
      const from = fields(self.engineNow.config);
      const to = fields(args as ExtEngineConfig);
      const keys = [...new Set([...Object.keys(from), ...Object.keys(to)])].sort();
      const changes = keys.filter((k) => from[k] !== to[k]).map((field) => ({ field, from: from[field] ?? "", to: to[field] ?? "" }));
      const live = self.engineNow.config.live_restore === true;
      return { changes, restart: changes.length > 0, warning: changes.length ? { key: live ? "reason.docker.engine_restart_live" : "reason.docker.engine_restart", args: { unit: "docker.service" } } : undefined };
    },
  };
  return self satisfies RuntimesSource;
}
