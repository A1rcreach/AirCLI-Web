import { describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useFormDraft } from "./index";

interface Draft {
  name: string;
  note: string;
  enabled: boolean;
}

const INITIAL: Draft = { name: "", note: "", enabled: false };

describe("useFormDraft", () => {
  it("初始时 draft 等于 initial 快照且不 dirty", () => {
    const { result } = renderHook(() => useFormDraft(INITIAL));
    expect(result.current.draft).toEqual(INITIAL);
    expect(result.current.initial).toEqual(INITIAL);
    expect(result.current.dirty).toBe(false);
  });

  it("setField / patch 更新草稿并判定 dirty；改回原值后不再 dirty", () => {
    const { result } = renderHook(() => useFormDraft(INITIAL));
    act(() => result.current.setField("name", "alice"));
    expect(result.current.draft.name).toBe("alice");
    expect(result.current.dirty).toBe(true);
    act(() => result.current.patch({ note: "n", enabled: true }));
    expect(result.current.draft).toEqual({ name: "alice", note: "n", enabled: true });
    act(() => result.current.patch({ name: "", note: "", enabled: false }));
    expect(result.current.dirty).toBe(false);
  });

  it("reset 回到当前 initial；传入新基准时替换 initial 与 draft", () => {
    const { result } = renderHook(() => useFormDraft({ ...INITIAL, name: "base" }));
    act(() => result.current.setField("name", "changed"));
    act(() => result.current.reset());
    expect(result.current.draft.name).toBe("base");
    act(() => result.current.reset({ name: "bob", note: "b", enabled: true }));
    expect(result.current.initial.name).toBe("bob");
    expect(result.current.draft).toEqual({ name: "bob", note: "b", enabled: true });
    expect(result.current.dirty).toBe(false);
  });

  it("字段级错误：validate 写入，修改该字段时清除", () => {
    const { result } = renderHook(() =>
      useFormDraft(INITIAL, { validate: (d) => (d.name.trim() ? undefined : { name: "必填" }) }),
    );
    act(() => {
      result.current.validate();
    });
    expect(result.current.errors).toEqual({ name: "必填" });
    expect(result.current.hasErrors).toBe(true);
    act(() => result.current.setField("name", "ok"));
    expect(result.current.errors).toEqual({});
    act(() => result.current.setFieldError("note", "太长"));
    expect(result.current.errors.note).toBe("太长");
    act(() => result.current.setFieldError("note", undefined));
    expect(result.current.hasErrors).toBe(false);
  });

  it("submit：校验失败不执行 action；成功时维护 submitting 态", async () => {
    const { result } = renderHook(() =>
      useFormDraft(INITIAL, { validate: (d) => (d.name.trim() ? undefined : { name: "必填" }) }),
    );
    const action = vi.fn(async () => {
      expect(result.current.submitting).toBe(true);
    });
    let ok = true;
    await act(async () => {
      ok = await result.current.submit(action);
    });
    expect(ok).toBe(false);
    expect(action).not.toHaveBeenCalled();
    expect(result.current.errors.name).toBe("必填");

    act(() => result.current.setField("name", "carol"));
    await act(async () => {
      ok = await result.current.submit(action);
    });
    expect(ok).toBe(true);
    expect(action).toHaveBeenCalledWith({ name: "carol", note: "", enabled: false });
    expect(result.current.submitting).toBe(false);
  });

  it("submit：action 抛错时向上传递并复位 submitting", async () => {
    const { result } = renderHook(() => useFormDraft(INITIAL));
    await act(async () => {
      await expect(
        result.current.submit(async () => {
          throw new Error("boom");
        }),
      ).rejects.toThrow("boom");
    });
    expect(result.current.submitting).toBe(false);
  });
});
