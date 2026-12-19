import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestSessionSource, signInSession } from "../../session/testing";

const OPS = { "identity.session.list": verdict(true), "identity.session.revoke": verdict(true, "write", "standard") };

describe("设置页：我的登录会话", () => {
  it("“个人”组里有入口；只列自己的会话，当前会话有标记", async () => {
    const sessionSource = createTestSessionSource(undefined, [signInSession({ id: "a", current: true, createdAt: 1_766_000_300 }), signInSession({ id: "b", via: "remote-cli", createdAt: 1_766_000_200 }), signInSession({ id: "c", account: "li" })]);
    await renderRoute("/governance/settings/appearance", { sessionSource, accessSource: createTestFactSource({ ops: OPS }) });
    await userEvent.click(await screen.findByRole("link", { name: "我的登录会话" }));
    const list = await screen.findByRole("list", { name: "我的登录会话" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(within(list).getByText("当前会话")).toBeTruthy();
    expect(sessionSource.sessionCalls).toEqual(["list "]);
  });

  it("结束别的会话后重读；结束当前会话的确认写明会退出登录", async () => {
    const sessionSource = createTestSessionSource(undefined, [signInSession({ id: "a", current: true, createdAt: 1_766_000_300 }), signInSession({ id: "b", createdAt: 1_766_000_200 })]);
    await renderRoute("/governance/settings/sessions", { sessionSource, accessSource: createTestFactSource({ ops: OPS }) });
    const list = await screen.findByRole("list", { name: "我的登录会话" });
    const [current, other] = within(list).getAllByRole("listitem") as HTMLElement[];
    await userEvent.click(within(current as HTMLElement).getByRole("button", { name: "结束会话" }));
    expect(await screen.findByText("结束当前会话？你会立刻退出登录。")).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(within(other as HTMLElement).getByRole("button", { name: "结束会话" }));
    expect(await screen.findByText("结束这个会话？它的令牌从下一个请求起被拒绝。")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "确认" }));
    await waitFor(() => expect(sessionSource.sessionCalls).toContain("revoke b"));
    await waitFor(() => expect(within(screen.getByRole("list", { name: "我的登录会话" })).getAllByRole("listitem")).toHaveLength(1));
  });
});
