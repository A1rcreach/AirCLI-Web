import { describe, expect, it } from "vitest";
import { act, render, waitFor } from "@testing-library/react";
import { createAuthRedirectTestRouter } from "../routing/testing";
import { SessionContext } from "./session-context";
import { SessionScopeClearContext } from "./session-scope";
import { createTestSessionSource } from "./testing";
import { useSignedOutRedirect } from "./useSignedOutRedirect";
import { parseLoginSearch } from "./redirect";

async function mountWithRouter(initialEntry: string, keepHookOnLogin = false) {
  const session = createTestSessionSource();

  function Guard() {
    useSignedOutRedirect();
    return null;
  }

  const { element, history, navigateTo } = await createAuthRedirectTestRouter(
    initialEntry,
    (outlet) => (
      <SessionContext.Provider value={session}>
        <SessionScopeClearContext.Provider value={() => undefined}>
        {keepHookOnLogin ? <Guard /> : null}
        {outlet}
        </SessionScopeClearContext.Provider>
      </SessionContext.Provider>
    ),
    <>
      {keepHookOnLogin ? null : <Guard />}
      <div data-testid="overview">overview</div>
    </>,
    parseLoginSearch,
  );
  render(element);
  return { session, history, navigateTo };
}

describe("useSignedOutRedirect 死循环回归守卫", () => {
  it("401 跳转 /login 后 href 变化不会重订阅或套娃 redirect", async () => {
    const { session, history } = await mountWithRouter("/overview?tab=nodes", true);

    act(() => session.signOut());

    await waitFor(() => {
      expect(history.location.pathname).toBe("/login");
    });

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(history.location.pathname).toBe("/login");
    expect(history.location.href).toBe("/login?redirect=%2Foverview%3Ftab%3Dnodes");
    expect(history.location.href).not.toContain("%2Flogin");
  });

  it("已在 /login 时收到 401 不会触发重定向或修改 URL", async () => {
    const { session, history } = await mountWithRouter("/login?redirect=%2Foverview", true);
    const before = history.location.href;

    act(() => session.signOut());
    await act(async () => {
      await Promise.resolve();
    });

    expect(history.location.href).toBe(before);
  });

  it("重新登录成功后重置失效状态，再次 401 时可重新跳回 /login", async () => {
    const { session, history, navigateTo } = await mountWithRouter("/overview", false);

    act(() => session.signOut());
    await waitFor(() => expect(history.location.pathname).toBe("/login"));

    await act(async () => {
      await session.login({ account: "zhu", password: "pw" });
      await navigateTo("/overview");
    });
    await waitFor(() => expect(history.location.pathname).toBe("/overview"));

    await act(async () => {
      await Promise.resolve();
    });
    expect(history.location.pathname).toBe("/overview");

    act(() => session.signOut());
    await waitFor(() => expect(history.location.pathname).toBe("/login"));
    expect(history.location.href).toBe("/login?redirect=%2Foverview");
  });
});
