import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import type { AppClient } from "../../api";

function tokensClient(): AppClient & { calls: Array<{ op: string; params: unknown }> } {
  const calls: Array<{ op: string; params: unknown }> = [];
  const tokens = [
    {
      id: "tok-1",
      name: "ci-deploy",
      account: "zhu",
      ops: ["service.restart"],
      nodes: ["node-1"],
      services: [],
      created_at: 1_700_000_000,
      expires_at: Math.floor(Date.now() / 1000) + 86400,
      revoked_at: 0,
      last_used_at: 0,
    },
  ];
  return {
    calls,
    async call(op: string, params?: unknown) {
      calls.push({ op, params });
      if (op === "identity.token.list") return tokens.map((item) => ({ ...item }));
      if (op === "identity.token.create") {
        const p = params as { name: string };
        return { id: "tok-2", name: p.name, token: "airctl_tok_secret_once_xyz" };
      }
      if (op === "identity.token.revoke") {
        const p = params as { id: string };
        const t = tokens.find((item) => item.id === p.id);
        if (t) t.revoked_at = Math.floor(Date.now() / 1000);
        return {};
      }
      return {};
    },
    forNode() {
      return this;
    },
  } as unknown as AppClient & { calls: Array<{ op: string; params: unknown }> };
}

describe("作用域 API 令牌管理", () => {
  it("签发带作用域约束的令牌后单次展示明文，关闭横幅后不再保留明文", async () => {
    const client = tokensClient();
    const user = userEvent.setup();
    await renderRoute("/governance/identity/tokens", {
      accessSource: createTestFactSource({
        ops: {
          "identity.account.list": verdict(true),
          "identity.token.list": verdict(true),
          "identity.token.create": verdict(true, "write"),
        },
      }),
      client,
    });

    expect(await screen.findByText("ci-deploy")).toBeInTheDocument();
    expect(screen.getByText("ops: service.restart")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "签发 API 令牌" }));
    const dialog = await screen.findByRole("dialog", { name: "签发 API 令牌" });
    await user.type(within(dialog).getByLabelText("令牌名称"), "github-actions");
    await user.type(within(dialog).getByLabelText("允许的操作（逗号分隔，留空不限）"), "service.restart, service.show");
    await user.type(within(dialog).getByLabelText("允许的主机（逗号分隔，留空不限）"), "hk-01");
    await user.type(within(dialog).getByLabelText("允许的服务（逗号分隔，留空不限）"), "nginx");
    await user.click(within(dialog).getByRole("button", { name: "创建" }));

    await waitFor(() =>
      expect(client.calls).toContainEqual({
        op: "identity.token.create",
        params: {
          name: "github-actions",
          ops: ["service.restart", "service.show"],
          nodes: ["hk-01"],
          services: ["nginx"],
          expires_in_seconds: 2592000,
        },
      }),
    );
    expect(await screen.findByText("airctl_tok_secret_once_xyz")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "完成" }));
    expect(screen.queryByText("airctl_tok_secret_once_xyz")).toBeNull();
  });

  it("吊销现有令牌需确认并在完成后隐藏操作按钮", async () => {
    const client = tokensClient();
    const user = userEvent.setup();
    await renderRoute("/governance/identity/tokens", {
      accessSource: createTestFactSource({
        ops: {
          "identity.account.list": verdict(true),
          "identity.token.list": verdict(true),
          "identity.token.revoke": verdict(true, "write", "standard"),
        },
      }),
      client,
    });

    expect(await screen.findByText("ci-deploy")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "吊销" }));
    expect(await screen.findByText("确认吊销令牌 ci-deploy？")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "确认" }));

    await waitFor(() => expect(client.calls).toContainEqual({ op: "identity.token.revoke", params: { id: "tok-1" } }));
    expect(await screen.findByText("已吊销 API 令牌")).toBeInTheDocument();
    expect(await screen.findByText("已吊销")).toBeInTheDocument();
  });
});
