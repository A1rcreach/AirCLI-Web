/**
 * 控制服务传输层：网页调用控制服务的唯一通道（POST /api/op/<op>、会话入口 POST /api/login、/api/logout，以及 GET /api/contract）。
 * 每个请求都带契约头 X-AirCreach-Contract: <构建时编进来的契约指纹>（src/contract/contract.ts）；控制服务对不上就 409 AIR-CONTRACT，
 * 这类失败在 ControlError.contractMismatch 和响应元信息里标出来，由契约守卫（contract-guard.ts）整页提示。
 * 解析统一响应信封 {result, authz_revision} / {error: {code, text, request_id}}（调用方只按 code 判断；text 是契约 messages 里的 err.detail.* 键与参数，由读者按界面语言渲染），并把每次响应携带的 authz_revision 广播给订阅者（权限模块据此判断快照是否过期）。
 * 确认档位令牌按 "<tier>:<op>" 写进确认头；档位由创建时注入的 confirmTier 解析（应用里接权限快照），调用方不传。
 */
import { fingerprint as contractFingerprint } from "../contract/catalog/fingerprint";
import type { ConfirmTier } from "../contract/contract";
import type { ExtCallParams, ExtOpName, OpName, OpParams, OpResults } from "./ops";

export type { ConfirmTier };

export interface ControlResponse<T> {
  result: T;
  /** 后端信封上的授权修订号（读不到时后端给 0）；应答不是信封时为 null */
  authzRevision: number | null;
}

export class ControlError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code: string | null,
    readonly requestId: string | null,
    readonly authzRevision: number | null,
    /** 后端错误详情：契约 messages 的键与参数；网络失败等没有信封时为 null */
    readonly text: { key: string; args?: Record<string, string> } | null = null,
  ) {
    super(message);
    this.name = "ControlError";
  }
  /** 控制服务说网页的契约指纹和它的不一致（升级后还开着旧页面，AIR-CONTRACT）：重试没用，只能刷新 */
  get contractMismatch(): boolean {
    return this.code === "AIR-CONTRACT";
  }
  /** 网络不通或服务不可用：界面按“未连接”处理 */
  get offline(): boolean {
    return this.status === 0 || this.status === 502 || this.status === 503;
  }
}

/** 判断错误是否为控制面「能力未配置 / 未启用」（HTTP 501 AIR-UNSUPPORTED） */
export const isUnsupportedError = (err: unknown): boolean => err instanceof ControlError && err.code === "AIR-UNSUPPORTED";

export interface ControlCallOptions {
  signal?: AbortSignal;
  /** 目标节点 ID（用于 Hub → Spoke 跨节点路由，写入 X-AirCreach-Node；空或本机不传） */
  nodeId?: string;
}

/** 每次响应（成功或失败）上的元信息：授权修订号、连接状态、HTTP 状态（0 表示没连上）、是否因契约不一致被拒 */
export interface ControlResponseMeta {
  authzRevision: number | null;
  online: boolean;
  status: number;
  contractMismatch: boolean;
}

export interface LoginParams {
  account: string;
  password: string;
  /** 账号开了两步验证时的当前验证码 */
  totp?: string;
}

export interface LoginResult {
  account: string;
  /** 会话到期时间（Unix 秒） */
  expiresAt: number;
}

/**
 * 若 op 的参数类型所有字段都可选（或为 Empty），调用时可省略 params；
 * 否则 params 必填且由契约 OpParams[K] 精确约束。
 */
export type OpCallArgs<K extends OpName> = Record<never, never> extends OpParams[K]
  ? [params?: OpParams[K], options?: ControlCallOptions]
  : [params: OpParams[K], options?: ControlCallOptions];

export interface ControlTransport {
  call<K extends OpName>(op: K, ...args: OpCallArgs<K>): Promise<ControlResponse<OpResults[K]>>;
  /** 契约驱动的运行时/服务扩展调用（仅限 extensions 声明的 runtime.ext.* / service.ext.*） */
  callExt<K extends ExtOpName>(op: K, params: ExtCallParams, options?: ControlCallOptions): Promise<ControlResponse<OpResults[K]>>;
  /** 用密码（和验证码）开会话；会话令牌由后端写进 HttpOnly cookie，网页拿不到 */
  login(params: LoginParams): Promise<LoginResult>;
  /** 结束当前会话并清掉 cookie */
  logout(): Promise<void>;
  /** GET /api/contract（无需登录）：控制服务现在说的契约指纹 */
  contract(signal?: AbortSignal): Promise<string>;
  /** 这个网页构建时编进来的契约指纹（每个请求的契约头） */
  readonly fingerprint: string;
  onResponse(listener: (meta: ControlResponseMeta) => void): () => void;
}

const REQUEST_HEADER = "X-AirCreach-Request";
const CONFIRM_HEADER = "X-AirCreach-Confirm";
const CONTRACT_HEADER = "X-AirCreach-Contract";
const NODE_HEADER = "X-AirCreach-Node";

interface Envelope {
  result?: unknown;
  authz_revision?: number;
  /** code 是稳定的 AIR-* 码（契约的 ErrorCode），text 是 err.detail.* 文案键，request_id 对应审计的请求 ID（没有时为空串） */
  error?: { code?: string; text?: { key?: string; args?: Record<string, string> }; request_id?: string };
}

export function createControlTransport({ fetchImpl = (...a: Parameters<typeof fetch>) => fetch(...a), base = "", confirmTier = () => "none", fingerprint = contractFingerprint }: { fetchImpl?: typeof fetch; base?: string; confirmTier?: (op: string) => ConfirmTier; fingerprint?: string } = {}): ControlTransport {
  const listeners = new Set<(meta: ControlResponseMeta) => void>();
  const emit = (meta: ControlResponseMeta) => listeners.forEach((l) => l(meta));

  /** 唯一的请求实现：统一请求头（契约头每个请求都带）、信封解析、错误归一和元信息广播；params 为 undefined 时是 GET */
  async function send<T>(path: string, params: unknown, extra: Record<string, string>, signal?: AbortSignal): Promise<ControlResponse<T>> {
    const get = params === undefined;
    const headers: Record<string, string> = { [CONTRACT_HEADER]: fingerprint, ...(get ? {} : { "Content-Type": "application/json", [REQUEST_HEADER]: "1" }), ...extra };
    let res: Response;
    try {
      res = await fetchImpl(base + path, get ? { method: "GET", headers, credentials: "same-origin", signal } : { method: "POST", headers, body: JSON.stringify(params), credentials: "same-origin", signal });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") throw err;
      emit({ authzRevision: null, online: false, status: 0, contractMismatch: false });
      throw new ControlError(0, err instanceof Error ? err.message : String(err), null, null, null);
    }
    let body: Envelope;
    try {
      body = (await res.json()) as Envelope;
    } catch {
      body = {};
    }
    const rev = typeof body.authz_revision === "number" ? body.authz_revision : null;
    if (!res.ok || body.error) {
      const detail = body.error?.text?.key ? { key: body.error.text.key, args: body.error.text.args } : null;
      const err = new ControlError(res.status, detail?.key || res.statusText, body.error?.code || null, body.error?.request_id || null, rev, detail);
      emit({ authzRevision: rev, online: !err.offline, status: res.status, contractMismatch: err.contractMismatch });
      throw err;
    }
    emit({ authzRevision: rev, online: true, status: res.status, contractMismatch: false });
    return { result: body.result as T, authzRevision: rev };
  }

  const dispatchOp = <K extends OpName>(op: K, params: unknown, options: ControlCallOptions): Promise<ControlResponse<OpResults[K]>> => {
    const tier = confirmTier(op);
    const extra: Record<string, string> = {};
    if (tier !== "none") extra[CONFIRM_HEADER] = tier + ":" + op;
    if (options.nodeId) extra[NODE_HEADER] = options.nodeId;
    return send<OpResults[K]>("/api/op/" + op, params, extra, options.signal);
  };

  return {
    call<K extends OpName>(op: K, ...args: OpCallArgs<K>): Promise<ControlResponse<OpResults[K]>> {
      const [params = {}, options = {}] = args;
      return dispatchOp(op, params, options);
    },
    callExt<K extends ExtOpName>(op: K, params: ExtCallParams, options: ControlCallOptions = {}): Promise<ControlResponse<OpResults[K]>> {
      return dispatchOp(op, params, options);
    },
    async login(params) {
      const { result } = await send<{ account: string; expires_at: number }>("/api/login", params, {});
      return { account: result.account, expiresAt: result.expires_at };
    },
    async logout() {
      await send("/api/logout", {}, {});
    },
    async contract(signal) {
      const { result } = await send<{ fingerprint: string }>("/api/contract", undefined, {}, signal);
      return result.fingerprint;
    },
    fingerprint,
    onResponse(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** 为指定节点构造固定路由的传输层（同步绑定 nodeId，绝不在异步等待后回读可变全局作用域） */
export function bindTransportNode(transport: ControlTransport, pinnedNodeId: string | null): ControlTransport {
  const target = pinnedNodeId ?? undefined;
  const withNode = (options?: ControlCallOptions): ControlCallOptions =>
    target ? { ...options, nodeId: options?.nodeId ?? target } : (options ?? {});
  return {
    ...transport,
    call<K extends OpName>(op: K, ...args: OpCallArgs<K>): Promise<ControlResponse<OpResults[K]>> {
      const [params, options] = args;
      return transport.call(op, ...([params, withNode(options)] as OpCallArgs<K>));
    },
    callExt<K extends ExtOpName>(op: K, params: ExtCallParams, options?: ControlCallOptions): Promise<ControlResponse<OpResults[K]>> {
      return transport.callExt(op, params, withNode(options));
    },
  };
}
