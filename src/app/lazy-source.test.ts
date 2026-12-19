import { describe, expect, it, vi } from "vitest";
import { lazyAsyncSource, lazyServicesSource } from "./lazy-source";
import type { ServicesSource, TerminalSession } from "../modules/services/source";

interface Demo {
  list(x: number): Promise<string>;
}

describe("域数据源惰性代理", () => {
  it("首次调用前不加载，多次调用只加载一次并转发参数与结果", async () => {
    const impl: Demo = { list: vi.fn(async (x: number) => "v" + x) };
    const load = vi.fn(async () => impl);
    const src = lazyAsyncSource(load);
    expect(load).not.toHaveBeenCalled();
    await expect(src.list(1)).resolves.toBe("v1");
    await expect(src.list(2)).resolves.toBe("v2");
    expect(load).toHaveBeenCalledTimes(1);
    expect(impl.list).toHaveBeenCalledTimes(2);
  });

  it("不会被当成 thenable", async () => {
    const load = vi.fn(async (): Promise<Demo> => ({ list: async () => "x" }));
    const src = lazyAsyncSource(load);
    expect((src as unknown as { then?: unknown }).then).toBeUndefined();
    await Promise.resolve();
    expect(load).not.toHaveBeenCalled();
  });

  it("服务域 terminal 先返回转发句柄，加载完成后按序接上缓存的输入，close 后不再打开", async () => {
    const real: TerminalSession = { write: vi.fn(), resize: vi.fn(), close: vi.fn() };
    const terminal = vi.fn(() => real);
    const list = vi.fn(async () => []);
    const load = vi.fn(async () => ({ terminal, list }) as unknown as ServicesSource);
    const src = lazyServicesSource(load);
    const events = { onStart: vi.fn(), onOutput: vi.fn(), onEnd: vi.fn() };
    const s = src.terminal({ name: "a" } as Parameters<ServicesSource["terminal"]>[0], events);
    s.write("ls\n");
    s.resize(10, 20);
    await vi.waitFor(() => expect(real.write).toHaveBeenCalledWith("ls\n"));
    expect(real.resize).toHaveBeenCalledWith(10, 20);
    await src.list();
    expect(load).toHaveBeenCalledTimes(1);

    const s2 = src.terminal({ name: "b" } as Parameters<ServicesSource["terminal"]>[0], events);
    s2.close();
    await Promise.resolve();
    await Promise.resolve();
    expect(terminal).toHaveBeenCalledTimes(1);
  });
});
