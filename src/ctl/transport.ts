/**
 * CTL 传输层：网页调用 CTL 的唯一通道（POST /api/op/<op>，以及会话入口 POST /api/login、/api/logout）。
 * 解析统一响应信封 {result, authz_revision} / {error}，并把每次响应携带的 authz_revision 广播给订阅者（权限模块据此判断快照是否过期）。
 * 确认档位令牌按 "<tier>:<op>" 写进确认头；档位由创建时注入的 confirmTier 解析（应用里接权限快照），调用方不传。
 */
export type ConfirmTier = "none" | "click" | "hold";

export interface CtlResponse<T> {
  result: T;
  /** 后端信封上的授权修订号（读不到时后端给 0）；应答不是信封时为 null */
  authzRevision: number | null;
}

export class CtlError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code: string | null,
    readonly requestId: string | null,
    readonly authzRevision: number | null,
  ) {
    super(message);
    this.name = "CtlError";
  }
  /** 网络不通或服务不可用：界面按“未连接”处理 */
  get offline(): boolean {
    return this.status === 0 || this.status === 502 || this.status === 503;
  }
}

export interface CtlCallOptions {
  signal?: AbortSignal;
}

/** 每次响应（成功或失败）上的元信息：授权修订号、连接状态、HTTP 状态（0 表示没连上） */
export interface CtlResponseMeta {
  authzRevision: number | null;
  online: boolean;
  status: number;
}

export interface LoginParams {
  user: string;
  password: string;
  /** 账号开了两步验证时的当前验证码 */
  totp?: string;
}

export interface LoginResult {
  user: string;
  /** 会话到期时间（Unix 秒） */
  expiresAt: number;
}

export interface CtlTransport {
  call<T>(op: string, params?: unknown, options?: CtlCallOptions): Promise<CtlResponse<T>>;
  /** 用密码（和验证码）开会话；会话令牌由后端写进 HttpOnly cookie，网页拿不到 */
  login(params: LoginParams): Promise<LoginResult>;
  /** 结束当前会话并清掉 cookie */
  logout(): Promise<void>;
  onResponse(listener: (meta: CtlResponseMeta) => void): () => void;
}

const REQUEST_HEADER = "X-AirCreach-Request";
const CONFIRM_HEADER = "X-AirCreach-Confirm";

interface Envelope {
  result?: unknown;
  authz_revision?: number;
  error?: { message?: string; code?: string; request_id?: string };
}

export function createCtlTransport({ fetchImpl = (...a: Parameters<typeof fetch>) => fetch(...a), base = "", confirmTier = () => "none" }: { fetchImpl?: typeof fetch; base?: string; confirmTier?: (op: string) => ConfirmTier } = {}): CtlTransport {
  const listeners = new Set<(meta: CtlResponseMeta) => void>();
  const emit = (meta: CtlResponseMeta) => listeners.forEach((l) => l(meta));

  /** 唯一的请求实现：统一请求头、信封解析、错误归一和元信息广播 */
  async function post<T>(path: string, params: unknown, extra: Record<string, string>, signal?: AbortSignal): Promise<CtlResponse<T>> {
    const headers: Record<string, string> = { "Content-Type": "application/json", [REQUEST_HEADER]: "1", ...extra };
    let res: Response;
    try {
      res = await fetchImpl(base + path, { method: "POST", headers, body: JSON.stringify(params), credentials: "same-origin", signal });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") throw err;
      emit({ authzRevision: null, online: false, status: 0 });
      throw new CtlError(0, err instanceof Error ? err.message : String(err), null, null, null);
    }
    let body: Envelope;
    try {
      body = (await res.json()) as Envelope;
    } catch {
      body = {};
    }
    const rev = typeof body.authz_revision === "number" ? body.authz_revision : null;
    if (!res.ok || body.error) {
      const err = new CtlError(res.status, body.error?.message ?? res.statusText, body.error?.code ?? null, body.error?.request_id ?? null, rev);
      emit({ authzRevision: rev, online: !err.offline, status: res.status });
      throw err;
    }
    emit({ authzRevision: rev, online: true, status: res.status });
    return { result: body.result as T, authzRevision: rev };
  }

  return {
    call<T>(op: string, params: unknown = {}, options: CtlCallOptions = {}) {
      const tier = confirmTier(op);
      return post<T>("/api/op/" + op, params, tier === "none" ? {} : { [CONFIRM_HEADER]: tier + ":" + op }, options.signal);
    },
    async login(params) {
      const { result } = await post<{ user: string; expires_at: number }>("/api/login", params, {});
      return { user: result.user, expiresAt: result.expires_at };
    },
    async logout() {
      await post("/api/logout", {}, {});
    },
    onResponse(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
