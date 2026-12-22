import { describe, expect, it, vi } from "vitest";
import { createControlSessionChannel, type WebSocketLike } from "./session";
import { createControlServicesSource } from "../modules/services/source";
import { createControlTransport } from "./transport";

/** WebSocket 替身：记下地址、子协议与发出的消息；测试用 serverSend / serverClose 模拟服务端 */
class SocketDouble implements WebSocketLike {
  static last: SocketDouble | null = null;
  readyState = 0;
  protocol = "";
  sent: unknown[] = [];
  onopen: ((e: Event) => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onclose: ((e: CloseEvent) => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  constructor(
    readonly url: string,
    readonly requested: string,
  ) {
    SocketDouble.last = this;
  }
  open() {
    this.readyState = 1;
    this.protocol = this.requested;
    this.onopen?.(new Event("open"));
  }
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  serverSend(msg: unknown) {
    this.onmessage?.(new MessageEvent("message", { data: JSON.stringify(msg) }));
  }
  serverClose(code: number, reason = "") {
    this.readyState = 3;
    this.onclose?.({ code, reason } as CloseEvent);
  }
  close(code?: number) {
    this.serverClose(code ?? 1000);
  }
}

const channel = (probe = vi.fn(async () => undefined)) => createControlSessionChannel({ origin: () => "wss://console.example", fingerprint: "f".repeat(64), confirmTier: (op) => (op === "service.ext.docker.exec" ? "critical" : "none"), probe, connect: (url, protocol) => new SocketDouble(url, protocol) });
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));

describe("会话通道", () => {
  it("连 /api/session/channel、子协议 airctl.session；第一条是带确认令牌和契约指纹的会话请求，之后是 session.input", () => {
    const frames: unknown[] = [];
    const ends: unknown[] = [];
    const h = channel().open("service.ext.docker.exec", { name: "web", cmd: ["/bin/sh"], tty: true, rows: 40, cols: 120 }, { onFrame: (f) => frames.push(f), onEnd: (e) => ends.push(e) });
    const ws = SocketDouble.last as SocketDouble;
    expect([ws.url, ws.requested]).toEqual(["wss://console.example/api/session/channel", "airctl.session"]);
    ws.open();
    h.input({ rows: 50, cols: 160 });
    expect(ws.sent).toEqual([
      { id: "1", op: "service.ext.docker.exec", params: { name: "web", cmd: ["/bin/sh"], tty: true, rows: 40, cols: 120 }, confirm: "critical:service.ext.docker.exec", contract: "f".repeat(64) },
      { id: "1", op: "session.input", params: { rows: 50, cols: 160 } },
    ]);
    ws.serverSend({ id: "1", ok: true, more: true, result: { container: "abc" } });
    ws.serverSend({ id: "1", ok: true, more: false, result: { container: "abc", ended: "exited", exit: 0 } });
    ws.serverClose(1000);
    expect(frames).toEqual([{ container: "abc" }]);
    expect(ends).toEqual([{ kind: "result", result: { container: "abc", ended: "exited", exit: 0 } }]);
  });

  it("最终响应是错误：带 AIR-* 码；关闭码 1008 的 reason 是消息键，并探一下登录；结束只报一次", () => {
    const probe = vi.fn(async () => undefined);
    const ends: { kind: string; code?: number; reason?: unknown; error?: { code: string | null } }[] = [];
    channel(probe).open("service.ext.docker.exec", {}, { onFrame: () => undefined, onEnd: (e) => ends.push(e as never) });
    const ws = SocketDouble.last as SocketDouble;
    ws.open();
    ws.serverSend({ id: "1", ok: false, more: false, error: { code: "AIR-UNSUPPORTED", text: { key: "err.detail.unsupported" } }, request_id: "r-1" });
    ws.serverClose(1000);
    expect(ends[0]?.error?.code).toBe("AIR-UNSUPPORTED");
    channel(probe).open("service.ext.docker.exec", {}, { onFrame: () => undefined, onEnd: (e) => ends.push(e as never) });
    const ws2 = SocketDouble.last as SocketDouble;
    ws2.open();
    ws2.serverClose(1008, "reason.session.signed_out");
    ws2.serverClose(1006);
    expect(ends.slice(1)).toEqual([{ kind: "closed", code: 1008, reason: { key: "reason.session.signed_out" } }]);
    expect(probe).toHaveBeenCalledTimes(1);
  });

  it("容器终端：输入按 UTF-8 → base64 发，超过 32 KiB 分块；输出解码成字节；容器 ID 先到", () => {
    const transport = createControlTransport({ fetchImpl: (async () => new Response("{}")) as unknown as typeof fetch });
    const source = createControlServicesSource(transport, channel());
    const out: string[] = [];
    const started: string[] = [];
    const term = source.terminal({ name: "web", cmd: ["/bin/sh"], user: "", tty: true, rows: 24, cols: 80 }, { onStart: (c) => started.push(c), onOutput: (b) => out.push(new TextDecoder().decode(b)), onEnd: () => undefined });
    const ws = SocketDouble.last as SocketDouble;
    ws.open();
    term.write("ls 中文\r");
    term.write("x".repeat(32 * 1024 + 5));
    term.resize(30, 100);
    ws.serverSend({ id: "1", ok: true, more: true, result: { container: "c1" } });
    ws.serverSend({ id: "1", ok: true, more: true, result: { data: b64("你好\r\n") } });
    const inputs = ws.sent.slice(1) as { params: { data?: string; rows?: number } }[];
    expect(inputs[0]?.params.data).toBe(b64("ls 中文\r"));
    expect(inputs.slice(1, 3).map((m) => atob(m.params.data ?? "").length)).toEqual([32 * 1024, 5]);
    expect(inputs[3]?.params).toEqual({ rows: 30, cols: 100 });
    expect(started).toEqual(["c1"]);
    expect(out).toEqual(["你好\r\n"]);
  });
});
