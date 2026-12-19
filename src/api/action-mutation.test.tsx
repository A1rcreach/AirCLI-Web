import { describe, expect, it, vi } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "../i18n/I18nProvider";
import { ToastProvider } from "../components/base/ToastProvider";
import { SettingsProvider } from "../settings/SettingsProvider";
import { createTestSettingSource } from "../settings/testing";
import { ControlError } from "../control";
import { useActionMutation, normalizeActionError } from "./action-mutation";
import { queryKeys, queryMatchers } from "./keys";

function wrapper(qc: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <SettingsProvider source={createTestSettingSource()} hints={[]}>
      <I18nProvider>
        <ToastProvider>
          <QueryClientProvider client={qc}>{children}</QueryClientProvider>
        </ToastProvider>
      </I18nProvider>
    </SettingsProvider>
  );
}

function seeded() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  for (const key of [
    queryKeys.hub.sso.accounts,
    queryKeys.hub.sso.sessions,
    queryKeys.host.services.list(null),
    queryKeys.host.runtimes.list(null),
    queryKeys.host.services.detail(null, "web"),
  ]) {
    qc.setQueryData(key, { seeded: true });
  }
  return qc;
}

const invalid = (qc: QueryClient, key: readonly unknown[]) => qc.getQueryState(key)?.isInvalidated === true;

describe("useActionMutation 标准写操作管道", () => {
  it("成功后只精准失效声明的 key，并触发 onSuccess", async () => {
    const qc = seeded();
    const onSuccess = vi.fn();
    const { result } = renderHook(
      () => useActionMutation({ mutationFn: async (name: string) => name, invalidate: [queryKeys.hub.sso.accounts], onSuccess }),
      { wrapper: wrapper(qc) },
    );
    let ok = false;
    await act(async () => {
      ok = await result.current.run("alice");
    });
    expect(ok).toBe(true);
    expect(onSuccess).toHaveBeenCalledWith("alice", "alice");
    expect(invalid(qc, queryKeys.hub.sso.accounts)).toBe(true);
    expect(invalid(qc, queryKeys.hub.sso.sessions)).toBe(false);
    expect(invalid(qc, queryKeys.host.services.list(null))).toBe(false);
  });

  it("支持匹配器失效：宿主机域匹配器不误伤其他域", async () => {
    const qc = seeded();
    const { result } = renderHook(
      () => useActionMutation({ mutationFn: async () => undefined, invalidate: [queryMatchers.hostServices] }),
      { wrapper: wrapper(qc) },
    );
    await act(async () => {
      await result.current.run(undefined);
    });
    expect(invalid(qc, queryKeys.host.services.list(null))).toBe(true);
    expect(invalid(qc, queryKeys.host.services.detail(null, "web"))).toBe(true);
    expect(invalid(qc, queryKeys.host.runtimes.list(null))).toBe(false);
  });

  it("失败时不失效任何查询，错误被规范化，run 返回 false，runAsync 抛出原错误", async () => {
    const qc = seeded();
    const failure = new ControlError(409, "冲突", "AIR-CONFLICT", "req-1", null);
    const onError = vi.fn();
    const { result } = renderHook(
      () =>
        useActionMutation({
          mutationFn: async () => {
            throw failure;
          },
          errorToast: false,
          invalidate: [queryKeys.hub.sso.accounts],
          onError,
        }),
      { wrapper: wrapper(qc) },
    );
    let ok = true;
    await act(async () => {
      ok = await result.current.run(undefined);
    });
    expect(ok).toBe(false);
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ message: "冲突", code: "AIR-CONFLICT", requestId: "req-1", status: 409 }),
      undefined,
    );
    await expect(result.current.runAsync(undefined)).rejects.toBe(failure);
    await waitFor(() => expect(result.current.error?.code).toBe("AIR-CONFLICT"));
    expect(invalid(qc, queryKeys.hub.sso.accounts)).toBe(false);
  });

  it("invalidateOnError 可按错误类型在失败后精准重读", async () => {
    const qc = seeded();
    const { result } = renderHook(
      () =>
        useActionMutation({
          mutationFn: async () => {
            throw new ControlError(409, "冲突", "AIR-CONFLICT", null, null);
          },
          errorToast: false,
          invalidateOnError: (err) => (err.code === "AIR-CONFLICT" ? [queryMatchers.hostServiceDetail("web")] : undefined),
        }),
      { wrapper: wrapper(qc) },
    );
    await act(async () => {
      await result.current.run(undefined);
    });
    expect(invalid(qc, queryKeys.host.services.detail(null, "web"))).toBe(true);
    expect(invalid(qc, queryKeys.host.services.list(null))).toBe(false);
  });

  it("normalizeActionError 对非 ControlError 也给出稳定形状", () => {
    expect(normalizeActionError(new Error("boom"))).toMatchObject({ message: "boom", code: null, requestId: null, status: null });
    expect(normalizeActionError("x")).toMatchObject({ message: "x", code: null });
  });
});
