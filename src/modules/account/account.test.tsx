import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestSessionSource, signInSession } from "../../session/testing";

const OPS = {
  "identity.session.list": verdict(true),
  "identity.session.revoke": verdict(true, "write", "standard"),
};

describe("个人域：偏好设置 / 我的登录会话 / 性能与诊断", () => {
  it("/account/settings 仅展示个人偏好分类，侧栏含个人会话与性能诊断，不含系统策略写入项", async () => {
    await renderRoute("/account/settings/appearance", {
      accessSource: createTestFactSource({ ops: OPS }),
    });
    expect(await screen.findByRole("heading", { name: "外观" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "我的登录会话" })).toHaveAttribute("href", "/account/sessions");
    expect(screen.getByRole("link", { name: "性能与诊断" })).toHaveAttribute("href", "/account/performance");
    expect(screen.queryByRole("link", { name: "登录与令牌" })).toBeNull();
    expect(document.querySelector("[data-app-shell]")?.getAttribute("data-scope")).toBe("account");
  });

  it("/account/sessions 只列自己的会话，结束别的会话后重读，结束当前会话写明会退出登录", async () => {
    const sessionSource = createTestSessionSource(undefined, [
      signInSession({ id: "a", current: true, createdAt: 1_766_000_300 }),
      signInSession({ id: "b", via: "remote-cli", createdAt: 1_766_000_200 }),
      signInSession({ id: "c", account: "li" }),
    ]);
    await renderRoute("/account/settings/appearance", {
      sessionSource,
      accessSource: createTestFactSource({ ops: OPS }),
    });
    await userEvent.click(await screen.findByRole("link", { name: "我的登录会话" }));
    const list = await screen.findByRole("list", { name: "我的登录会话" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(within(list).getByText("当前会话")).toBeTruthy();
    expect(sessionSource.sessionCalls).toEqual(["list "]);

    const [current, other] = within(list).getAllByRole("listitem") as HTMLElement[];
    await userEvent.click(within(current as HTMLElement).getByRole("button", { name: "结束会话" }));
    expect(await screen.findByText("结束当前会话？你会立刻退出登录。")).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(within(other as HTMLElement).getByRole("button", { name: "结束会话" }));
    expect(await screen.findByText("结束这个会话？它的令牌从下一个请求起被拒绝。")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "确认" }));
    await waitFor(() => expect(sessionSource.sessionCalls).toContain("revoke b"));
    await waitFor(() =>
      expect(within(screen.getByRole("list", { name: "我的登录会话" })).getAllByRole("listitem")).toHaveLength(1),
    );
  });

  it("/account/performance 独立挂载性能与诊断页", async () => {
    await renderRoute("/account/performance", {
      accessSource: createTestFactSource({ ops: OPS }),
    });
    expect(await screen.findByRole("heading", { name: "性能与诊断" })).toBeInTheDocument();
  });
});
