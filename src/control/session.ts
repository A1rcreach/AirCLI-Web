/**
 * 控制服务的会话通道：网页里 WebSocket 的唯一封装（页面里不直接 new），承载流式的会话 op（如 service.ext.docker.exec）。
 * 连接 <同源 ws(s)>/api/session/channel，子协议 airctl.session；会话 cookie 由浏览器带上，带不了别的头，
 * 所以确认令牌（"<tier>:<op>"，档位同确认头）与契约指纹放进第一条消息（会话请求）。之后的输入、调整大小、关闭标准输入都是 session.input。
 * 服务端每条消息是一个 api.Response：more:true 的是中间帧，more:false 的是最终响应（成功或带 error）。
 * 关闭码：1000 = 最后一条消息就是最终响应；1008 / 1002 / 1003 / 1007 / 1009 的 reason 是消息目录键（reason.session.*）；
 * 1006 是连接被拒或断网（可能是升级前的 401、403、400），此时用一个轻量的读 op 探一下（probe），让登录与契约守卫按平常的路径处理。
 * 一条连接一个会话；断了就结束，不能接回（重连是新会话，要重新确认）。
 */
import { SessionChannelPath, SessionProtocol } from "../contract/catalog/session";
import { fingerprint as contractFingerprint } from "../contract/catalog/fingerprint";
import type { ConfirmTier, Text } from "../contract/contract";
import { ControlError } from "./transport";
import type { OpName } from "./ops";

/** WebSocket 里这里用到的部分（测试里换成替身） */
export interface WebSocketLike {
  readonly readyState: number;
  readonly protocol: string;
  onopen: ((e: Event) => void) | null;
  onmessage: ((e: MessageEvent) => void) | null;
  onclose: ((e: CloseEvent) => void) | null;
  onerror: ((e: Event) => void) | null;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

/** 会话怎么结束的：最终响应成功（result）、最终响应是错误（error，ControlError）、通道被关（closed：关闭码与消息目录键） */
export type SessionEnd<R> = { kind: "result"; result: R } | { kind: "error"; error: ControlError } | { kind: "closed"; code: number; reason: Text | null };

export interface SessionHandlers<F, R> {
  /** 通道已打开、会话请求已发出 */
  onOpen?: () => void;
  /** more:true 的中间帧 */
  onFrame: (frame: F) => void;
  /** 会话结束（只来一次） */
  onEnd: (end: SessionEnd<R>) => void;
}

export interface SessionHandle {
  /** 发一条 session.input（参数照契约：data 是 base64，或 rows+cols，或 eof） */
  input(params: Readonly<Record<string, unknown>>): void;
  /** 由网页结束会话（服务端按 client 结束） */
  close(): void;
}

export interface SessionOpenOptions {
  /** 目标节点 ID（用于 Hub → Spoke 远端交互会话） */
  nodeId?: string;
}

export interface SessionChannel {
  open<F, R>(op: OpName, params: unknown, handlers: SessionHandlers<F, R>, options?: SessionOpenOptions): SessionHandle;
}

export interface ControlSessionChannelOptions {
  /** 通道地址的主机部分；缺省是当前页面的 ws(s)://host */
  origin?: () => string;
  fingerprint?: string;
  confirmTier?: (op: string) => ConfirmTier;
  probe?: () => Promise<unknown>;
  connect?: (url: string, protocol: string) => WebSocketLike;
}

const OPEN = 1;
const ID = "1";

interface ResponseFrame {
  id?: string;
  ok?: boolean;
  result?: unknown;
  more?: boolean;
  error?: { code?: string; text?: { key?: string; args?: Record<string, string> } };
  request_id?: string;
  authz_revision?: number;
}

const pageOrigin = () => (location.protocol === "https:" ? "wss://" : "ws://") + location.host;

export function createControlSessionChannel({ origin = pageOrigin, fingerprint = contractFingerprint, confirmTier = () => "none", probe, connect = (url, protocol) => new WebSocket(url, protocol) }: ControlSessionChannelOptions = {}): SessionChannel {
  return {
    open<F, R>(op: OpName, params: unknown, h: SessionHandlers<F, R>, options?: SessionOpenOptions): SessionHandle {
      const ws = connect(origin() + SessionChannelPath, SessionProtocol);
      let last: SessionEnd<R> | null = null;
      let ended = false;
      const finish = (end: SessionEnd<R>) => {
        if (ended) return;
        ended = true;
        h.onEnd(end);
      };
      const send = (msg: unknown) => {
        if (ws.readyState === OPEN && !ended) ws.send(JSON.stringify(msg));
      };
      ws.onopen = () => {
        const tier = confirmTier(op);
        send({
          id: ID,
          op,
          params,
          ...(tier === "none" ? {} : { confirm: tier + ":" + op }),
          contract: fingerprint,
          ...(options?.nodeId ? { node_id: options.nodeId } : {}),
        });
        h.onOpen?.();
      };
      ws.onmessage = (e) => {
        if (typeof e.data !== "string") return;
        let r: ResponseFrame;
        try {
          r = JSON.parse(e.data) as ResponseFrame;
        } catch {
          return;
        }
        if (r.more) {
          h.onFrame(r.result as F);
          return;
        }
        const detail = r.error?.text?.key ? { key: r.error.text.key, args: r.error.text.args } : null;
        last = r.ok === false || r.error ? { kind: "error", error: new ControlError(400, detail?.key ?? "", r.error?.code ?? null, r.request_id || null, typeof r.authz_revision === "number" ? r.authz_revision : null, detail) } : { kind: "result", result: r.result as R };
      };
      ws.onclose = (e) => {
        if (ended) return;
        if (last) return finish(last);
        if (e.code === 1006 || e.code === 1008) void probe?.().catch(() => undefined);
        finish({ kind: "closed", code: e.code, reason: e.reason ? { key: e.reason } : null });
      };
      return {
        input: (p) => send({ id: ID, op: "session.input", params: p }),
        close() {
          if (ended) return;
          ws.close(1000);
        },
      };
    },
  };
}
