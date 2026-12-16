import { describe, expect, it } from "vitest";
import { base64ToBytes, bytesToBase64, focusToInput, keyToInput, pasteToInput, utf8Chunks } from ".";

const k = (key: string, mods: Partial<{ ctrlKey: boolean; altKey: boolean; metaKey: boolean; shiftKey: boolean }> = {}, appCursor = false) => keyToInput({ key, ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, ...mods }, { appCursor });

describe("终端按键与字节", () => {
  it("按键按 xterm 序列：回车 CR、退格 DEL、方向键、Ctrl+字母、Alt 加 ESC；Meta 与认不得的键交给浏览器", () => {
    expect([k("a"), k("Enter"), k("Backspace"), k("ArrowUp"), k("Delete"), k("F5"), k("Escape"), k("Tab")]).toEqual(["a", "\r", "\x7f", "\x1b[A", "\x1b[3~", "\x1b[15~", "\x1b", "\t"]);
    expect([k("c", { ctrlKey: true }), k("d", { ctrlKey: true }), k("[", { ctrlKey: true }), k(" ", { ctrlKey: true })]).toEqual(["\x03", "\x04", "\x1b", "\x00"]);
    expect([k("b", { altKey: true }), k("Tab", { shiftKey: true }), k("Backspace", { altKey: true }), k("Backspace", { ctrlKey: true })]).toEqual(["\x1bb", "\x1b[Z", "\x1b\x7f", "\b"]);
    expect([k("v", { metaKey: true }), k("C", { ctrlKey: true, shiftKey: true }), k("Shift"), k("CapsLock")]).toEqual([null, null, null, null]);
  });

  it("应用光标键模式（DECCKM）：方向键、Home、End 改发 ESC O x；带修饰键时仍是 CSI 1;m x", () => {
    expect([k("ArrowUp", {}, true), k("ArrowLeft", {}, true), k("Home", {}, true), k("End", {}, true)]).toEqual(["\x1bOA", "\x1bOD", "\x1bOH", "\x1bOF"]);
    expect([k("ArrowUp"), k("Home"), k("End")]).toEqual(["\x1b[A", "\x1b[H", "\x1b[F"]);
    expect([k("ArrowRight", { ctrlKey: true }, true), k("ArrowLeft", { shiftKey: true }), k("ArrowUp", { altKey: true }), k("ArrowDown", { ctrlKey: true, shiftKey: true })]).toEqual(["\x1b[1;5C", "\x1b[1;2D", "\x1b[1;3A", "\x1b[1;6B"]);
  });

  it("功能键与编辑键：F1–F4 用 SS3，其余 CSI n ~；修饰键写成第二个参数", () => {
    expect([k("F1"), k("F4"), k("F12"), k("PageUp"), k("PageDown"), k("Insert"), k("Delete", { ctrlKey: true })]).toEqual(["\x1bOP", "\x1bOS", "\x1b[24~", "\x1b[5~", "\x1b[6~", "\x1b[2~", "\x1b[3;5~"]);
    expect([k("F1", { shiftKey: true }), k("F5", { altKey: true })]).toEqual(["\x1b[1;2P", "\x1b[15;3~"]);
  });

  it("粘贴：换行变回车；程序开了括号粘贴时前后加标记并去掉内容里的 ESC", () => {
    expect(pasteToInput("a\nb\r\nc")).toBe("a\rb\rc");
    expect(pasteToInput("ls\nid", { bracketedPaste: true })).toBe("\x1b[200~ls\rid\x1b[201~");
    expect(pasteToInput("x\x1b[201~rm -rf", { bracketedPaste: true })).toBe("\x1b[200~x[201~rm -rf\x1b[201~");
  });

  it("焦点事件：获得 ESC [I，失去 ESC [O", () => {
    expect([focusToInput(true), focusToInput(false)]).toEqual(["\x1b[I", "\x1b[O"]);
  });

  it("base64 往返；UTF-8 分块不切开多字节字符", () => {
    const bytes = new TextEncoder().encode("终端 ok");
    expect(Array.from(base64ToBytes(bytesToBase64(bytes)))).toEqual(Array.from(bytes));
    const chunks = utf8Chunks("ab中文", 4);
    expect(chunks.map((c) => new TextDecoder().decode(c))).toEqual(["ab", "中", "文"]);
  });
});
