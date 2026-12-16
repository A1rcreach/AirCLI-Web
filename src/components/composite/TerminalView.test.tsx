import { afterEach, describe, expect, it, vi } from "vitest";
import { act, createEvent, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import { createScreen, writeScreen } from "../../primitive/terminal";
import { TerminalView } from "./TerminalView";

const term = (data: string, cols = 20, rows = 4) => writeScreen(createScreen(cols, rows), data);
const show = (s: ReturnType<typeof term>, onInput = vi.fn(), extra: Partial<Parameters<typeof TerminalView>[0]> = {}) =>
  renderWithProviders(<TerminalView screen={s} title="窗口标题" label="终端" onInput={onInput} {...extra} />).then(() => onInput);

afterEach(() => vi.restoreAllMocks());

describe("TerminalView", () => {
  it("画屏幕里的行；宽字符固定占两格宽；标题优先用程序设的（OSC 0 / 2）", async () => {
    await show(term("\x1b]2;vim — a.txt\x07hello\r\n中文x"));
    expect(screen.getByText("hello")).toBeInTheDocument();
    expect(screen.getByText("中").style.width).toBe("2ch");
    expect(screen.getByText("vim — a.txt")).toBeInTheDocument();
    expect(screen.queryByText("窗口标题")).toBeNull();
  });

  it("没有程序设的标题就用传入的标题", async () => {
    await show(term("x"));
    expect(screen.getByText("窗口标题")).toBeInTheDocument();
  });

  it("光标按程序设的形状画：失焦空心框，聚焦后方块 / 下划线 / 竖条；程序把它藏起来（CSI ? 25 l）就不画", async () => {
    await show(term("ab"));
    await show(term("ab\x1b[3 q"));
    await show(term("ab\x1b[5 q"));
    await show(term("ab\x1b[?25l"));
    const figures = screen.getAllByRole("figure");
    const cursor = (i: number) => figures[i]?.querySelector("code span[aria-hidden]");
    expect(cursor(0)?.className).toContain("outline");
    const focusOn = (i: number) => act(async () => (screen.getAllByRole("textbox")[i] as HTMLElement).focus());
    await focusOn(0);
    expect(cursor(0)?.className).toContain("bg-[var(--term-6)]");
    await focusOn(1);
    expect(cursor(1)?.className).toContain("border-b-2");
    await focusOn(2);
    expect(cursor(2)?.className).toContain("border-l-2");
    expect(cursor(3)).toBeNull();
  });

  it("按键跟随应用光标键模式：关时 CSI A，开时 SS3 A；带 Ctrl 时 CSI 1;5 A", async () => {
    const plain = await show(term("x"));
    const box = screen.getByRole("textbox");
    box.focus();
    await userEvent.keyboard("{ArrowUp}");
    expect(plain).toHaveBeenLastCalledWith("\x1b[A");
    plain.mockClear();
    await userEvent.keyboard("{Control>}{ArrowUp}{/Control}");
    expect(plain).toHaveBeenLastCalledWith("\x1b[1;5A");
  });

  it("应用光标键模式开着时方向键发 ESC O A", async () => {
    const send = await show(term("\x1b[?1h"));
    screen.getByRole("textbox").focus();
    await userEvent.keyboard("{ArrowUp}");
    expect(send).toHaveBeenLastCalledWith("\x1bOA");
  });

  it("粘贴：括号粘贴开着时前后加标记，没开时换行变回车", async () => {
    const send = await show(term("\x1b[?2004h"));
    const box = screen.getByRole("textbox");
    fireEvent.paste(box, { clipboardData: { getData: () => "ls\nid" } });
    expect(send).toHaveBeenLastCalledWith("\x1b[200~ls\rid\x1b[201~");
  });

  it("括号粘贴没开：换行变回车", async () => {
    const send = await show(term("x"));
    fireEvent.paste(screen.getByRole("textbox"), { clipboardData: { getData: () => "a\nb" } });
    expect(send).toHaveBeenLastCalledWith("a\rb");
  });

  it("焦点事件：程序开了 1004 才在获得与失去焦点时发 ESC [I / ESC [O", async () => {
    const off = await show(term("x"));
    screen.getByRole("textbox").focus();
    expect(off).not.toHaveBeenCalled();
    const on = await show(term("\x1b[?1004h"));
    const box = screen.getAllByRole("textbox")[1] as HTMLElement;
    box.focus();
    expect(on).toHaveBeenLastCalledWith("\x1b[I");
    box.blur();
    expect(on).toHaveBeenLastCalledWith("\x1b[O");
  });

  describe("鼠标与滚轮", () => {
    /** 字符格 10×20 像素，屏幕从 (0,0) 起 */
    const mockGeometry = () =>
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
        const probe = this.textContent === "MMMMMMMMMM";
        return { left: 0, top: 0, right: 0, bottom: 0, x: 0, y: 0, width: probe ? 100 : 200, height: probe ? 20 : 80, toJSON: () => ({}) };
      });

    it("程序开了鼠标上报（1000 + 1006）：按下与松开按 SGR 上报，坐标是字符格", async () => {
      mockGeometry();
      const send = await show(term("\x1b[?1000h\x1b[?1006h"));
      const pre = screen.getByRole("figure").querySelector("pre") as HTMLElement;
      fireEvent.mouseDown(pre, { clientX: 35, clientY: 45, button: 0 });
      expect(send).toHaveBeenLastCalledWith("\x1b[<0;4;3M");
      fireEvent.mouseUp(pre, { clientX: 35, clientY: 45, button: 0 });
      expect(send).toHaveBeenLastCalledWith("\x1b[<0;4;3m");
    });

    it("按住 Shift 不上报（留给浏览器选择文字）；程序没开鼠标上报也不上报", async () => {
      mockGeometry();
      const send = await show(term("\x1b[?1000h\x1b[?1006h"));
      const pre = screen.getByRole("figure").querySelector("pre") as HTMLElement;
      fireEvent.mouseDown(pre, { clientX: 35, clientY: 45, button: 0, shiftKey: true });
      expect(send).not.toHaveBeenCalled();
      const none = await show(term("x"));
      fireEvent.mouseDown(screen.getAllByRole("figure")[1]?.querySelector("pre") as HTMLElement, { clientX: 35, clientY: 45, button: 0 });
      expect(none).not.toHaveBeenCalled();
    });

    it("备用屏上滚轮：没开鼠标上报就当方向键；开了就上报滚轮", async () => {
      mockGeometry();
      const arrows = await show(term("\x1b[?1049h"));
      const pre = screen.getByRole("figure").querySelector("pre") as HTMLElement;
      const wheel = createEvent.wheel(pre, { deltaY: -40, clientX: 5, clientY: 5 });
      fireEvent(pre, wheel);
      expect(arrows).toHaveBeenLastCalledWith("\x1b[A\x1b[A\x1b[A");
      expect(wheel.defaultPrevented).toBe(true);
      const reported = await show(term("\x1b[?1049h\x1b[?1000h\x1b[?1006h"));
      const pre2 = screen.getAllByRole("figure")[1]?.querySelector("pre") as HTMLElement;
      fireEvent(pre2, createEvent.wheel(pre2, { deltaY: 40, clientX: 5, clientY: 5 }));
      expect(reported).toHaveBeenLastCalledWith("\x1b[<65;1;1M");
    });

    it("主屏上滚轮照常滚动回滚区，不发任何东西", async () => {
      mockGeometry();
      const send = await show(term("a\r\nb"));
      const pre = screen.getByRole("figure").querySelector("pre") as HTMLElement;
      const wheel = createEvent.wheel(pre, { deltaY: 40, clientX: 5, clientY: 5 });
      fireEvent(pre, wheel);
      expect(send).not.toHaveBeenCalled();
      expect(wheel.defaultPrevented).toBe(false);
    });
  });

  it("标题栏的“全屏”按钮放大终端、再点一次退出；放大时背景压暗，点背景也能退出", async () => {
    await show(term("x"));
    const fig = screen.getByRole("figure");
    expect(fig.className).not.toContain("fixed");
    await userEvent.click(screen.getByRole("button", { name: "全屏" }));
    expect(screen.getByRole("figure").className).toContain("fixed");
    expect(screen.getByRole("button", { name: "退出全屏" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "退出全屏" }));
    expect(screen.getByRole("figure").className).not.toContain("fixed");
    await userEvent.click(screen.getByRole("button", { name: "全屏" }));
    const backdrop = document.querySelector("div.fixed.inset-0") as HTMLElement;
    await userEvent.click(backdrop);
    expect(screen.getByRole("figure").className).not.toContain("fixed");
  });
});
