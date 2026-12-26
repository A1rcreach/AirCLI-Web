import { isUnsupportedError, type ControlTransport } from "../../control";
import type {
  ConfigDiffPlan,
  ConfigHistoryResult,
  ConfigVersionResult,
  GatewayApplyParams,
  GatewayHistoryParams,
  GatewayPreviewParams,
  GatewayRollbackParams,
  GatewaySite as ContractGatewaySite,
} from "../../contract/contract";

/** 网关进程（控制服务的子进程）的状态（gateway.status，所有登录账号可读） */
export interface GatewayStatus {
  /** starting / running / backoff / stopped */
  phase: string;
  /** 代次：控制服务进程每启动一次网关程序加一；升级交接后也加一 */
  generation: number;
  pid: number;
  /** Unix 秒，0 = 还没有 */
  startedAt: number;
  /** 上次稳定运行以来的连续重启次数 */
  restarts: number;
  /** backoff 时的下次启动时间（Unix 秒），否则 0 */
  retryAt: number;
  lastExit: string;
  /** 沙箱，如 "landlock ABI 6"；空串 = 内核不提供，网关不会启动 */
  sandbox: string;
  /** 已存的站点数 */
  sites: number;
  /** 上次通过的配置里每张证书的落位 */
  certs: readonly PlacedCert[];
}

export interface PlacedCert {
  name: string;
  target: string;
  fingerprint: string;
  previousTarget: string;
  previousFingerprint: string;
}

export interface GatewayRoute {
  path: string;
  /** "console"（控制服务）、回环 "host:port" 或 "unix:/path" */
  upstream: string;
}

export interface GatewaySite {
  name: string;
  hosts: readonly string[];
  /** 证书名；空串 = 还没有证书，只响应 80 端口上的 ACME 验证 */
  cert: string;
  routes: readonly GatewayRoute[];
}

export interface GatewaySource {
  /** null = 控制服务没有配置网关（AIR-UNSUPPORTED） */
  status(signal?: AbortSignal): Promise<GatewayStatus | null>;
  sites(signal?: AbortSignal): Promise<readonly GatewaySite[]>;
  /** 新建或整体替换；只写 ctl.db，apply 之后才进网关 */
  setSite(site: GatewaySite): Promise<void>;
  deleteSite(name: string): Promise<void>;
  /** 渲染已存的站点、落位证书、加载并做健康检查；支持乐观锁与审计备注 */
  apply(params?: GatewayApplyParams): Promise<void>;
  /** 网关不可变配置版本历史（gateway.history） */
  history(params?: GatewayHistoryParams, signal?: AbortSignal): Promise<ConfigHistoryResult>;
  /** 网关历史脱敏快照（gateway.show） */
  show(revision?: number, signal?: AbortSignal): Promise<ConfigVersionResult>;
  /** 网关配置变更预演或回滚预演（gateway.preview） */
  preview(params?: GatewayPreviewParams, signal?: AbortSignal): Promise<ConfigDiffPlan>;
  /** 网关配置回滚至指定历史版本（gateway.rollback，管理员、critical） */
  rollback(params: GatewayRollbackParams): Promise<void>;
}

const toSite = (s: ContractGatewaySite): GatewaySite => ({ name: s.name, hosts: s.hosts ?? [], cert: s.cert, routes: s.routes ?? [] });

export function createControlGatewaySource(transport: ControlTransport): GatewaySource {
  return {
    async status(signal) {
      try {
        const { result: r } = await transport.call("gateway.status", {}, { signal });
        return {
          phase: r.phase,
          generation: r.generation,
          pid: r.pid,
          startedAt: r.started_at,
          restarts: r.restarts,
          retryAt: r.retry_at ?? 0,
          lastExit: r.last_exit ?? "",
          sandbox: r.sandbox,
          sites: r.sites,
          certs: (r.certs ?? []).map((c) => ({ name: c.name, target: c.target, fingerprint: c.fingerprint, previousTarget: c.previous_target ?? "", previousFingerprint: c.previous_fingerprint ?? "" })),
        };
      } catch (err) {
        if (isUnsupportedError(err)) return null;
        throw err;
      }
    },
    async sites(signal) {
      const { result } = await transport.call("gateway.site.list", {}, { signal });
      return (result.sites ?? []).map(toSite);
    },
    async setSite(site) {
      await transport.call("gateway.site.set", { site: { name: site.name, hosts: [...site.hosts], cert: site.cert, routes: site.routes.map((r) => ({ ...r })) } });
    },
    async deleteSite(name) {
      await transport.call("gateway.site.delete", { name });
    },
    async apply(params) {
      await transport.call("gateway.apply", params ?? {});
    },
    async history(params, signal) {
      const r = (await transport.call("gateway.history", params ?? {}, { signal })).result;
      return { ...r, versions: r.versions ?? [] };
    },
    async show(revision, signal) {
      return (await transport.call("gateway.show", revision !== undefined ? { revision } : {}, { signal })).result;
    },
    async preview(params, signal) {
      return (await transport.call("gateway.preview", params ?? {}, { signal })).result;
    },
    async rollback(params) {
      await transport.call("gateway.rollback", params);
    },
  };
}

declare module "../../ports/sources-context" {
  interface AppSourceRegistry {
    gateway: GatewaySource;
  }
}
