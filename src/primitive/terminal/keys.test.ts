import { describe, expect, it } from "vitest";
import { base64ToBytes, bytesToBase64, createScreen, keyToInput, pasteToInput, resizeScreen, utf8Chunks, writeScreen } from ".";

const k = (key: string, mods: Partial<{ ctrlKey: boolean; altKey: boolean; metaKey: boolean; shiftKey: boolean }> = {}) => keyToInput({ key, ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, ...mods });

describe("终端按键与字节", () => {
  it("按键按 xterm 序列：回车 CR、退格 DEL、方向键、Ctrl+字母、Alt 加 ESC；Meta 与认不得的键交给浏览器", () => {
    expect([k("a"), k("Enter"), k("Backspace"), k("ArrowUp"), k("Delete"), k("F5")]).toEqual(["a", "\r", "\x7f", "\x1b[A", "\x1b[3~", "\x1b[15~"]);
    expect([k("c", { ctrlKey: true }), k("d", { ctrlKey: true }), k("[", { ctrlKey: true }), k(" ", { ctrlKey: true })]).toEqual(["\x03", "\x04", "\x1b", "\x00"]);
    expect([k("b", { altKey: true }), k("Tab", { shiftKey: true })]).toEqual(["\x1bb", "\x1b[Z"]);
    expect([k("v", { metaKey: true }), k("C", { ctrlKey: true, shiftKey: true }), k("Shift"), k("CapsLock")]).toEqual([null, null, null, null]);
    expect(pasteToInput("a\nb\r\nc")).toBe("a\rb\rc");
  });

  it("base64 往返；UTF-8 分块不切开多字节字符", () => {
    const bytes = new TextEncoder().encode("终端 ok");
    expect(Array.from(base64ToBytes(bytesToBase64(bytes)))).toEqual(Array.from(bytes));
    const chunks = utf8Chunks("ab中文", 4);
    expect(chunks.map((c) => new TextDecoder().decode(c))).toEqual(["ab", "中", "文"]);
  });

  it("改大小：内容保留，光标停在原来那一行；变矮时上面的行进回滚区", () => {
    let s = writeScreen(createScreen(10, 4), "a\r\nb\r\nc");
    s = resizeScreen(s, 20, 2);
    expect(s.lines.map((l) => l.map((c) => c.ch).join(""))).toEqual(["a", "b", "c"]);
    expect([s.cols, s.rows, s.cursor.row, s.cursor.col]).toEqual([20, 2, 1, 1]);
    s = resizeScreen(s, 20, 5);
    expect(s.lines.length).toBe(5);
    expect(s.cursor.row).toBe(2);
  });
});
