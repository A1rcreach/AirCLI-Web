import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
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
      if (op === "identity.token.list") return tokens;
      if (op === "identity.token.create") {
        const p = params as { name: string };
        return { id: "tok-2", name: p.name, token: "airctl_tok_secret_once_xyz" };
      }
      return {};
    },
    forNode() {
      return this;
    },
  } as unknown as AppClient & { calls: Array<{ op: string; params: unknown }> };
}

describe("API 令牌模块", () => {
  it("lists API tokens and shows the one-time secret after creation", async () => {
    const client = tokensClient();
    const user = userEvent.setup();
    await renderRoute("/identity/tokens", {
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
    const dialog = await screen.findByRole("dialog");
    const nameInput = dialog.querySelector("input");
    expect(nameInput).not.toBeNull();
    if (nameInput) await user.type(nameInput, "github-actions");

    const createBtn = Array.from(dialog.querySelectorAll("button")).pop();
    expect(createBtn).toBeDefined();
    if (createBtn) await user.click(createBtn);

    await waitFor(() => expect(client.calls.some((c) => c.op === "identity.token.create")).toBe(true));
    expect(await screen.findByText("airctl_tok_secret_once_xyz")).toBeInTheDocument();
  });
});
