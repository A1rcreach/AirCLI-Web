import { useCallback, useEffect, useRef, useState } from "react";
import { Plug, TerminalSquare, Unplug } from "lucide-react";
import { showBackendText } from "../../i18n/backend-text";
import { useI18n } from "../../i18n/i18n-context";
import { tKey } from "../../i18n/locale";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Select } from "../../components/base/Select";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../components/composite/ActionButton";
import { InlineError } from "../../components/composite/InlineError";
import { TerminalView } from "../../components/composite/TerminalView";
import { createScreen, resizeScreen, writeScreen, type TermScreen } from "../../primitive/terminal";
import { panelRead } from "./ext";
import type { ServicePanel } from "./panels";
import type { Service, TerminalEnd, TerminalSession } from "./source";
import { useSources } from "../../app/sources-context";
import { useTargetHostCapability } from "../../app/host-capability";
import { useNodeScope } from "../../node-scope";

/** 可选的命令：镜像里常见的几个 shell */
const SHELLS = ["/bin/sh", "/bin/bash", "/bin/ash"] as const;
/** 量出真实大小之前的屏幕大小 */
const DEFAULT_COLS = 120;
const DEFAULT_ROWS = 32;

type TermState = { kind: "idle" } | { kind: "connecting" } | { kind: "live"; container: string } | { kind: "ended"; end: TerminalEnd };

/**
 * 容器终端面板（种类 terminal，由会话型扩展读 exec 填充）：经会话通道（WebSocket）连到容器里的 shell。
 * 连接要按 service.ext.docker.exec 的确认档位确认（管理员、critical）；连上后键盘输入直接进容器，窗口大小变了就告诉容器（resize）。
 * 一条连接一个会话：结束（进程退出、断开、空闲或到时限、出错）后屏幕保留，“重新连接”是新会话、要重新确认。
 * 离开页面时断开。容器现在不能开会话时（能力描述符 ext.exec 的原因）连接按钮置灰写原因。
 */
export function TerminalPanel({ service: s, panel }: { service: Service; panel: ServicePanel }) {
  const i18n = useI18n();
  const { t, tOr, text: renderText } = i18n;
  const { services: source } = useSources();
  const { nodeId } = useNodeScope();
  const read = panelRead(s, panel.id);
  const [shell, setShell] = useState<string>(SHELLS[0]);
  const [user, setUser] = useState("");
  const [state, setState] = useState<TermState>({ kind: "idle" });
  const [screen, setScreenState] = useState<TermScreen>(() => writeScreen(createScreen(DEFAULT_COLS, DEFAULT_ROWS), "\x1b[2m" + t("services.terminal.idleHint", { cmd: SHELLS[0] }) + "\x1b[0m"));
  const screenRef = useRef(screen);
  const session = useRef<TerminalSession | null>(null);
  /**
   * 会话代际：每次新建会话或作用域（节点 / 服务）切换都递增。回调只在自己那一代仍是当前代时才生效，
   * 旧会话迟到的 onStart / onOutput / onEnd 不会污染新节点或新服务的屏幕与状态。
   */
  const generation = useRef(0);
  const size = useRef({ cols: DEFAULT_COLS, rows: DEFAULT_ROWS });
  const title = tOr(panel.title, panel.title);
  /** 未连接时的初始屏幕：一句浅色提示（与首次挂载时一致） */
  const idleScreen = useCallback(
    () => writeScreen(createScreen(size.current.cols, size.current.rows), "\x1b[2m" + t("services.terminal.idleHint", { cmd: SHELLS[0] }) + "\x1b[0m"),
    [t],
  );
  // 清理函数只读取最新的初始屏幕，不把 idleScreen 放进依赖：切换语言不应断开当前会话
  const idleScreenRef = useRef(idleScreen);
  useEffect(() => {
    idleScreenRef.current = idleScreen;
  }, [idleScreen]);

  // 作用域切换（换节点或换服务）：关掉旧会话，状态复位为未连接，屏幕回到初始提示
  useEffect(
    () => () => {
      generation.current += 1;
      session.current?.close();
      session.current = null;
      setState({ kind: "idle" });
      const next = idleScreenRef.current();
      screenRef.current = next;
      setScreenState(next);
    },
    [nodeId, s.name],
  );

  /** 改屏幕；程序的查询（设备属性、光标位置……）产生的回答原样发回给它 */
  const update = useCallback((change: (sc: TermScreen) => TermScreen) => {
    const next = change(screenRef.current);
    screenRef.current = next;
    setScreenState(next);
    if (next.reply) session.current?.write(next.reply);
  }, []);
  const note = (text: string, color: number) => update((sc) => writeScreen(sc, (sc.cursor.col ? "\r\n" : "") + "\x1b[" + color + "m" + text + "\x1b[0m\r\n"));
  const endText = (end: TerminalEnd) =>
    end.kind === "result"
      ? tOr("services.terminal.ended." + (end.result.ended ?? "client"), end.result.ended ?? "client", { exit: end.result.exit ?? 0 })
      : end.kind === "closed"
        ? end.reason
          ? i18n.text(end.reason)
          : end.code === 1006
            ? t("services.terminal.dropped")
            : t("services.terminal.closed")
        : null;

  const connect = () => {
    const gen = ++generation.current;
    const previous = session.current;
    session.current = null;
    previous?.close();
    const current = () => generation.current === gen;
    const decoder = new TextDecoder();
    const { cols, rows } = size.current;
    update(() => createScreen(cols, rows));
    setState({ kind: "connecting" });
    session.current = source.terminal(
      { name: s.name, cmd: [shell], user, tty: true, rows, cols },
      {
        onStart: (container) => {
          if (!current()) return;
          setState({ kind: "live", container });
          note(t("services.terminal.started", { container: container.slice(0, 12) }), 2);
        },
        onOutput: (bytes) => {
          if (!current()) return;
          const text = decoder.decode(bytes, { stream: true });
          update((sc) => writeScreen(sc, text));
        },
        onEnd: (end) => {
          if (!current()) return;
          session.current = null;
          setState({ kind: "ended", end });
          const text = endText(end);
          if (text) note(text, end.kind === "result" && end.result.ended === "exited" && !end.result.exit ? 2 : 33);
        },
      },
    );
  };

  const onResize = useCallback((cols: number, rows: number) => {
    if (cols === size.current.cols && rows === size.current.rows) return;
    size.current = { cols, rows };
    update((sc) => resizeScreen(sc, cols, rows));
    session.current?.resize(rows, cols);
  }, [update]);

  const live = state.kind === "live";
  const busy = state.kind === "connecting" || live;
  const hostCap = useTargetHostCapability("docker");
  const blocked = hostCap.reason ?? (read.ok ? undefined : showBackendText(read.reason, renderText, t("services.noCaps")));
  const badge =
    state.kind === "live" ? (
      <Badge tone="success" dot live>
        {t("services.terminal.state.live")} · <span className="font-mono">{state.container.slice(0, 12)}</span>
      </Badge>
    ) : (
      <Badge tone={state.kind === "connecting" ? "info" : state.kind === "ended" && state.end.kind !== "result" ? "warning" : "neutral"} dot={state.kind === "connecting"}>
        {tKey(t, "services.terminal.state.", state.kind)}
      </Badge>
    );
  return (
    <section aria-label={title} className="flex min-h-0 flex-1 flex-col gap-3 narrow:gap-4">
      {/* 窄屏：说明收起，shell 与用户并排两列，连接按钮占满一行（拇指好按）；终端窗口吃掉余下的高度 */}
      <header className="grid grid-cols-2 items-end gap-3 narrow:flex narrow:flex-wrap narrow:gap-4">
        <div className="col-span-2 flex min-w-0 flex-1 items-start gap-3">
          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-fg">
            <TerminalSquare className="size-4.5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-medium text-fg">{title}</h3>
            <p className="mt-0.5 hidden max-w-[72ch] text-xs text-fg-tertiary narrow:block">{t("services.terminal.desc", { name: s.name })}</p>
          </div>
        </div>
        <div className="min-w-0 narrow:w-36">
          <Select label={t("services.terminal.shell")} options={SHELLS.map((v) => ({ value: v, label: <span className="font-mono">{v}</span> }))} value={shell} onValueChange={setShell} disabled={busy} />
        </div>
        <div className="min-w-0 narrow:w-40">
          <TextField label={t("services.terminal.user")} optional mono autoComplete="off" spellCheck={false} placeholder={t("services.terminal.userHint")} value={user} onChange={(e) => setUser(e.target.value)} disabled={busy} />
        </div>
        <div className="col-span-2 grid narrow:block">
        {busy ? (
          <Button icon={<Unplug aria-hidden className="size-3.5" />} onClick={() => session.current?.close()}>
            {t("services.terminal.disconnect")}
          </Button>
        ) : (
          <ActionButton op="service.ext.docker.exec" resource={s.name} variant="primary" icon={<Plug aria-hidden className="size-3.5" />} blocked={blocked} onRun={connect}>
            {state.kind === "ended" ? t("services.terminal.reconnect") : t("services.terminal.connect")}
          </ActionButton>
        )}
        </div>
      </header>
      {state.kind === "ended" && state.end.kind === "error" ? <InlineError error={state.end.error} /> : null}
      <TerminalView screen={screen} title={t("services.terminal.windowTitle", { name: s.name, cmd: shell })} label={title} status={badge} onInput={live ? (data) => session.current?.write(data) : undefined} onResize={onResize} focusKey={live ? state.container : undefined} />
    </section>
  );
}
