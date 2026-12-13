/**
 * CTL 传输层：网页调用 CTL 的唯一通道（POST /api/op/<op>）。
 * 解析统一响应信封 {result, authz_revision} / {error}，并把每次响应携带的 authz_revision 广播给订阅者（权限模块据此判断快照是否过期）。
 * 确认档位令牌按 "<tier>:<op>" 写进确认头；档位由创建时注入的 confirmTier 解析（应用里接权限快照），调用方不传。
 */
export type ConfirmTier = "none" | "click" | "hold";

export interface CtlResponse<T> {
  result: T;
  /** 后端信封上的授权修订号；后端小批次落地前可能缺失 */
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

export interface CtlTransport {
  call<T>(op: string, params?: unknown, options?: CtlCallOptions): Promise<CtlResponse<T>>;
  /** 订阅每次响应（成功或失败）上的 authz_revision 与连接状态 */
  onResponse(listener: (meta: { authzRevision: number | null; online: boolean }) => void): () => void;
}

const REQUEST_HEADER = "X-AirCreach-Request";
const CONFIRM_HEADER = "X-AirCreach-Confirm";

interface Envelope {
  result?: unknown;
  authz_revision?: number;
  error?: { message?: string; code?: string; request_id?: string };
}

export function createCtlTransport({ fetchImpl = (...a: Parameters<typeof fetch>) => fetch(...a), base = "", confirmTier = () => "none" }: { fetchImpl?: typeof fetch; base?: string; confirmTier?: (op: string) => ConfirmTier } = {}): CtlTransport {
  const listeners = new Set<(meta: { authzRevision: number | null; online: boolean }) => void>();
  const emit = (authzRevision: number | null, online: boolean) => listeners.forEach((l) => l({ authzRevision, online }));
  return {
    async call<T>(op: string, params: unknown = {}, options: CtlCallOptions = {}) {
      const headers: Record<string, string> = { "Content-Type": "application/json", [REQUEST_HEADER]: "1" };
      const tier = confirmTier(op);
      if (tier !== "none") headers[CONFIRM_HEADER] = tier + ":" + op;
      let res: Response;
      try {
        res = await fetchImpl(base + "/api/op/" + op, { method: "POST", headers, body: JSON.stringify(params), credentials: "same-origin", signal: options.signal });
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") throw err;
        emit(null, false);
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
        emit(rev, !err.offline);
        throw err;
      }
      emit(rev, true);
      return { result: body.result as T, authzRevision: rev };
    },
    onResponse(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
