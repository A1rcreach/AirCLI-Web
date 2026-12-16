import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createScreen, writeScreen, type TermScreen } from ".";
import { screenText } from "./testing";

/**
 * 真实程序的输出（fixtures/*.json，用 fixtures/record.sh 在 tmux 里录的）：把原始字节喂给屏幕模型，
 * 屏幕文字和光标要与 tmux 渲染同一份字节得到的一致。
 */
interface Fixture {
  name: string;
  cols: number;
  rows: number;
  data: string;
  screen: string[];
  cursor: [number, number];
}

const dir = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const fixtures: Fixture[] = readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .sort()
  .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as Fixture);

const play = (f: Fixture, chunk: number): TermScreen => {
  let s = createScreen(f.cols, f.rows);
  for (let i = 0; i < f.data.length; i += chunk) s = writeScreen(s, f.data.slice(i, i + chunk));
  return s;
};

/** tmux 的光标列在待换行时报 cols，我们停在最后一列 */
const cursorOf = (s: TermScreen): [number, number] => [s.cursor.col + (s.cursor.wrap ? 1 : 0), s.cursor.row];

describe("真实程序的输出", () => {
  it("夹具齐全：top、htop、vim（编辑与滚动）、less、样式", () => {
    expect(fixtures.map((f) => f.name)).toEqual(["htop", "less-page", "styles", "top", "vim-edit", "vim-scroll"]);
  });

  describe.each(fixtures)("$name", (f) => {
    it("整段喂入：屏幕文字与光标和 tmux 一致", () => {
      const s = play(f, f.data.length);
      expect(screenText(s)).toEqual(f.screen);
      expect(cursorOf(s)).toEqual(f.cursor);
    });

    it.each([1, 7, 61])("每 %i 个字符一段喂入，结果相同（半截序列、代理对）", (chunk) => {
      const whole = play(f, f.data.length);
      const parts = play(f, chunk);
      expect(screenText(parts)).toEqual(screenText(whole));
      expect(parts.cursor).toEqual(whole.cursor);
      expect(parts.alt).toBe(whole.alt);
    });
  });

  it("htop、vim、less 用备用屏，top 与样式样张留在主屏", () => {
    const alt = Object.fromEntries(fixtures.map((f) => [f.name, play(f, f.data.length).alt]));
    expect(alt).toEqual({ htop: true, "less-page": true, styles: false, top: false, "vim-edit": true, "vim-scroll": true });
  });

  it("htop 的功能键栏、vim 的状态行用了背景色和反显（擦除带背景色）", () => {
    const htop = fixtures.find((f) => f.name === "htop") as Fixture;
    const s = play(htop, htop.data.length);
    const last = s.lines[s.lines.length - 1] ?? [];
    expect(last.length).toBe(htop.cols);
    expect(last.some((c) => c.style.bg !== null)).toBe(true);
    const vim = fixtures.find((f) => f.name === "vim-scroll") as Fixture;
    const v = play(vim, vim.data.length);
    const status = v.lines[v.lines.length - 2] ?? [];
    expect(status.length).toBe(vim.cols);
    expect(status.some((c) => c.style.inverse || c.style.bg !== null)).toBe(true);
  });

  it("样式样张：属性、256 色、真彩色、宽字符、组合字符、光标定位后覆盖", () => {
    const f = fixtures.find((x) => x.name === "styles") as Fixture;
    const s = play(f, f.data.length);
    const row = (r: number) => s.lines[r] ?? [];
    expect(row(0)[0]?.style).toMatchObject({ bold: true });
    expect(row(0).find((c) => c.ch === "i" && c.style.italic)).toBeDefined();
    expect(row(0).find((c) => c.style.strike)).toBeDefined();
    expect(row(1).find((c) => c.ch === "o" && c.style.fg === 208)).toBeDefined();
    expect(row(1).find((c) => c.style.bg === 27 && c.style.fg === 231)).toBeDefined();
    expect(row(2).find((c) => c.style.fg === "#ff7828")).toBeDefined();
    expect(row(2).find((c) => c.style.fg === "#0ac85a")).toBeDefined();
    expect(row(3).filter((c) => c.wide).map((c) => c.ch).join("")).toBe("中文宽字符日本語");
    expect(row(3).find((c) => c.ch === "e\u0301")).toBeDefined();
    expect(screenText(s)[1]).toContain("OVERWRITE");
  });
});
